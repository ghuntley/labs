// Plays a few of the late set pieces in the real page with real keyboard, mouse and touch input.
//   node tests/big-lebowski/late/live.mjs [outdir]
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { launch } from '../tools/shot.mjs';
import { serve } from '../tools/serve.mjs';
import { chapterIndex } from '../../../games/big-lebowski/js/core/chapters.js';

const out = process.argv[2] || '/tmp/late-live'; fs.mkdirSync(out, { recursive: true });
const server = await serve(0), url = `http://localhost:${server.address().port}/games/big-lebowski/`;
const browser = await launch(), errors = [];

async function open(o) {
  const p = await (await browser.newContext(o)).newPage(); p.setDefaultTimeout(90000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
  await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + '?debug&q=low'); await p.waitForFunction(() => window.BL);
  return p;
}
// Starts at a checkpoint and hurries on until the wanted game or choice is up.
async function go(p, ch, s, m, kind) {
  await p.evaluate(([i, s, m]) => BL.launch(i, s, { until: m }), [chapterIndex(ch), s, m]);
  await p.waitForFunction(([ch, s]) => BL.screen === 'play' && BL.game?.ch.id === ch && BL.game.si === s && BL.stage.g === BL.game, [ch, s]);
  await p.evaluate(kind => { const g = BL.game; for (let n = 0; n < 3000 && g.game?.kind !== kind && g.ctl !== kind; n++) g.update(1 / 30, BL.pilot(g)); }, kind);
  await p.waitForTimeout(500);
  assert.ok(await p.evaluate(kind => BL.game.game?.kind === kind || BL.game.ctl === kind, kind), `${ch}: no ${kind}`);
}
const get = (p, f) => p.evaluate(f);
const snap = (p, n) => p.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 80 });

try {
  const p = await open({ viewport: { width: 1280, height: 720 } });

  await go(p, 'larry', 3, 0, 'smash');
  await p.waitForFunction(() => BL.game.game.rec <= 0);
  await p.keyboard.down('Space'); await p.waitForFunction(() => BL.game.game.v > 0.75); await p.keyboard.up('Space');
  await p.waitForFunction(() => BL.game.vars.dents.vette?.length === 1); await snap(p, 'smash'); console.log('ok smash');

  await go(p, 'showdown', 1, 0, 'choose');
  await p.click('#choices button >> nth=0'); await p.waitForFunction(() => BL.game.ask?.list.length === 2); await p.waitForTimeout(600);
  await snap(p, 'deduce');
  await p.keyboard.press('Digit1'); await p.waitForFunction(() => BL.game.hud.panel?.key === 'case1'); await p.waitForTimeout(500); await snap(p, 'board'); console.log('ok deduce');

  await go(p, 'treehorn', 2, 3, 'rub');
  await p.mouse.move(300, 300); await p.mouse.down();
  for (let i = 0; i < 6; i++) { await p.mouse.move(i % 2 ? 300 : 700, 300, { steps: 4 }); await p.waitForTimeout(80); }
  await p.mouse.up(); assert.ok(await get(p, () => BL.game.game.v > 0.1), 'rubbing with the mouse'); await snap(p, 'rub'); console.log('ok rub');

  await go(p, 'autobahn', 2, 0, 'cruise');
  const x0 = await get(p, () => BL.game.game.x);
  await p.keyboard.down('KeyA'); await p.waitForTimeout(700); await p.keyboard.up('KeyA');
  assert.ok(await get(p, () => BL.game.game.x) < x0 - 0.3, 'steering left');
  await p.keyboard.down('Space'); await p.waitForFunction(() => BL.game.vars.mirror); await p.waitForTimeout(400); await snap(p, 'mirror'); await p.keyboard.up('Space'); console.log('ok cruise');

  await go(p, 'gutterballs', 2, 2, 'dance');
  await p.waitForFunction(() => { const G = BL.game.game; return G.notes.some(n => !n.done && Math.abs(BL.game.vars.beat - n.b) < 0.15); }, null, { polling: 'raf' });
  await p.keyboard.press('ArrowLeft'); await p.waitForFunction(() => BL.game.game.hits > 0, null, { timeout: 5000 }); await snap(p, 'dance'); console.log('ok dance');

  await go(p, 'gutterballs', 4, 1, 'flee');
  await p.keyboard.press('Space'); await p.waitForFunction(() => BL.game.game.y > 0, null, { timeout: 5000 }); await snap(p, 'flee'); console.log('ok flee');
  await p.context().close();

  // a phone held upright
  const t = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await go(t, 'marmot', 0, 0, 'stir');
  for (let i = 0; i < 4; i++) { await t.tap('[data-act=act]'); await t.waitForTimeout(100); }
  assert.ok(await get(t, () => BL.game.game.done > 0.1), 'stirring by touch'); await snap(t, 'phone-stir'); console.log('ok phone stir');
  await go(t, 'autobahn', 0, 3, 'flip');
  const cdp = await t.context().newCDPSession(t), touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await touch('touchStart', 200, 400); for (let i = 1; i <= 5; i++) await touch('touchMove', 200 + i * 20, 400); await touch('touchEnd');
  await t.waitForFunction(() => BL.game.game.i > 0, null, { timeout: 5000 }); await t.waitForTimeout(400); await snap(t, 'phone-flip'); console.log('ok phone flip');
  await go(t, 'showdown', 1, 0, 'choose'); await snap(t, 'phone-deduce');
  await t.tap('#choices button >> nth=1'); await t.waitForFunction(() => BL.game.hud.panel?.key === 'case1'); await t.waitForTimeout(400); await snap(t, 'phone-board'); console.log('ok phone deduce');
  assert.deepEqual(errors, []);
} finally { await browser.close(); server.close(); }
