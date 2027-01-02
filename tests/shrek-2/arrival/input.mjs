// Plays a few of the act's mechanics with real keyboard, mouse and touch input.
// node tests/shrek-2/arrival/input.mjs [--out /tmp/input]
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { open, args } from '../tools/browser.mjs';
const A = args(), out = A.out || '/tmp/input'; mkdirSync(out, { recursive: true });

async function session(o, fn) {
  const B = await open({ ...o, query: 'trailer=1&q=low&nolock' }), p = B.page;
  const ev = (f, a) => p.evaluate(f, a);
  const step = (sec = 0.1) => ev(s => window.__TRAILER__.step(1 / 30, Math.max(1, Math.round(s * 30)), true), sec);
  const game = () => ev(() => { const s = window.__TRAILER__.app.g.ui.game; return s && JSON.parse(JSON.stringify(s)); });
  // Load a scene and let the bot carry it to the first mechanic of `kind`, then hand over.
  const reach = (ch, scene, kind) => ev(async ([ch, scene, kind, touch]) => {
    const T = window.__TRAILER__, { loadChapter } = await import('/games/shrek-2/core/registry.js');
    await T.load(ch, (await loadChapter(ch)).scenes.findIndex(s => s.id === scene), { hud: true, auto: true });
    T.touch(touch); T.hud(true);
    await T.until(g => g.ui.game?.kind === kind); T.app.g.auto = false; T.app.g.input.clear(); T.app.g.input.device = touch ? 'touch' : 'keys';
    T.app.controls.clear(); T.each(g => T.app.controls.poll(g));
    await T.step(1 / 30, 3);
  }, [ch, scene, kind, !!o.touch]);
  const shot = async n => { await ev(() => window.__TRAILER__.step(1 / 30, 1)); await p.screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 80 }); };
  try { await fn({ p, ev, step, game, reach, shot }); assert.deepEqual(B.errors, []); } finally { await B.close(); }
}

await session({ w: 960, h: 540 }, async ({ p, ev, step, game, reach, shot }) => {
  await reach('dinner', 'manners', 'select');
  await p.keyboard.down('KeyD'); await step(); await p.keyboard.up('KeyD'); await step();
  assert.equal((await game()).k, 3, 'D moves the selection');
  const [x, y] = await ev(async () => { const { project } = await import('/games/shrek-2/core/layout.js'); return project(window.__TRAILER__.app.g, [-0.76, 0.95, -3.6], innerWidth, innerHeight); });
  await p.mouse.move(x, y); await step();
  assert.equal((await game()).k, 0, 'hovering selects');
  await p.mouse.down(); await step(); await p.mouse.up(); await step(1.2);
  assert.equal((await game()).r, 1, 'click confirms');
  await shot('desk-select');

  await reach('dinner', 'duel', 'duel');
  await p.keyboard.down('KeyA'); await step(); await p.keyboard.up('KeyA'); await step();
  assert.equal((await game()).lane, 0, 'A sidesteps');
  await p.keyboard.press('Space'); await step(0.05);
  assert.ok((await game()).cool > 0, 'Space throws');

  await reach('journey', 'pop', 'nerve');
  await step(2); const v0 = (await game()).v;
  await p.keyboard.down('KeyJ'); await step(1); const s = await game(); await p.keyboard.up('KeyJ');
  assert.ok(s.v > v0 && s.br < 1, 'holding J breathes');

  await reach('prologue', 'forest', 'drive');
  await p.keyboard.down('KeyD'); await step(0.5); await p.keyboard.up('KeyD');
  assert.ok((await game()).x > 1, 'D steers');
  await p.keyboard.press('Space'); await step(0.1);
  assert.ok((await game()).y > 0, 'Space jumps');
  console.log('keyboard and mouse ok');
});

await session({ w: 390, h: 844, touch: true }, async ({ p, ev, step, game, reach, shot }) => {
  const cdp = await p.context().newCDPSession(p);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  const btn = async a => { const b = await p.locator(`button[data-a=${a}]`).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
  const tap = async pt => { await touch('touchStart', [pt]); await step(0.05); await touch('touchEnd', []); await step(0.05); };

  await reach('deal', 'drive', 'select'); await step(0.3); await shot('phone-menu');
  await tap(await btn('special')); assert.equal((await game()).k, 1, 'Next moves the selection');
  await step(0.4);
  const at = await ev(async () => { const { project } = await import('/games/shrek-2/core/layout.js'); return project(window.__TRAILER__.app.g, [6.2, 2.3, 0], innerWidth, innerHeight); });
  await tap(at.slice(0, 2)); assert.ok(!(await game()) || (await game()).r === 1, 'tapping the chosen panel confirms');

  await reach('journey', 'pop', 'nerve'); await step(1);
  await touch('touchStart', [await btn('act')]); await step(0.8); const s = await game(); await touch('touchEnd', []);
  assert.ok(s.br < 1, 'holding the button breathes'); await shot('phone-nerve');

  await reach('dinner', 'manners', 'select'); await shot('phone-select');
  await reach('dinner', 'duel', 'duel');
  // Steer and throw at the same time.
  await touch('touchStart', [[80, 700]]); await touch('touchMove', [[40, 700]]); await step(0.1);
  await touch('touchStart', [[40, 700], await btn('act')]); await step(0.05);
  const d = await game(); await touch('touchEnd', []);
  assert.equal(d.lane, 0, 'stick sidesteps'); assert.ok(d.cool > 0, 'throw while steering');
  console.log('touch ok');
});
