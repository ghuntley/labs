// Plays a few quest mechanics in the real page with real keys, mouse and touch.
//   node tests/shrek-the-third/quest/live.mjs
import assert from 'node:assert/strict';
import { serve, browser, page } from '../tools/lib.mjs';

const srv = await serve(0), b = await browser();
const sleep = ms => new Promise(r => setTimeout(r, ms));
let failed = 0;

async function open(ch, beat, o = {}) {
  const p = await page(b, `${srv.url}?ch=${ch}&beat=${beat}&q=min&nopause`, { size: o.size || '640x360', touch: o.touch });
  await p.waitForFunction(() => window.S3?.g?.state === 'play' && !window.S3.g.loading, null, { timeout: 120000 });
  return p;
}
// Let the autopilot carry the story up to the wanted mechanic, then hand over.
async function reach(p, kind) {
  await p.evaluate(async kind => {
    const g = window.S3.g; g.auto = true;
    for (let i = 0; i < 60 * 240 && g.ui.activity?.kind !== kind; i++) { g.step(1 / 60); await null; await null; if (i % 30 === 0) await new Promise(r => setTimeout(r)); }
    g.auto = false; g.input.clear();
  }, kind);
  assert.equal(await p.evaluate(() => window.S3.g.ui.activity?.kind), kind);
  await sleep(400);
}
const st = (p, ...keys) => p.evaluate(keys => { const s = window.S3.g.ui.activity; return s ? Object.fromEntries(['kind', 't', ...keys].map(k => [k, s[k]])) : {}; }, keys);
async function until(p, fn, ms = 60000) { const t0 = Date.now(); for (;;) { const s = await p.evaluate(fn); if (s) return s; if (Date.now() - t0 > ms) throw new Error('timed out'); await sleep(50); } }
const gone = (p, kind) => until(p, new Function(`return window.S3.g.ui.activity?.kind !== '${kind}'`));
async function check(name, fn) { try { await fn(); console.log('ok  ', name); } catch (e) { failed++; console.log('FAIL', name, e.message); } }

const p = await open('fire-of-truth', 1);
await check('trace follows the mouse', async () => {
  await reach(p, 'q-trace');
  for (let i = 0; i < 400; i++) { const s = await st(p, 'tx', 'ty'); if (s.kind !== 'q-trace') return; await p.mouse.move((s.tx / 2 + 0.5) * 640, (0.5 - s.ty / 2) * 360); await sleep(60); }
  throw new Error('never finished');
});
await p.evaluate(() => window.S3.play('worcestershire', 3)); await until(p, () => window.S3.g?.chapter?.id === 'worcestershire' && window.S3.g.state === 'play' && !window.S3.g.loading);
await check('charge holds and releases on Space', async () => {
  await reach(p, 'q-charge'); await sleep(500);
  await p.keyboard.down('Space'); await until(p, () => { const s = window.S3.g.ui.activity; return s.v > s.lo; }); await p.keyboard.up('Space');
  await gone(p, 'q-charge');
});
await p.evaluate(() => window.S3.play('showtime', 1)); await until(p, () => window.S3.g?.chapter?.id === 'showtime' && window.S3.g.state === 'play' && !window.S3.g.loading);
await check('parade slashes on click and leaps on Space', async () => {
  await reach(p, 'q-parade');
  await until(p, () => window.S3.g.ui.activity.items[0].ahead < 3.5); await p.mouse.click(320, 180);
  await until(p, () => window.S3.g.ui.activity.items[0].state !== 'wait');
  await until(p, () => window.S3.g.ui.activity.items[1].ahead < 3); await p.keyboard.press('Space');
  await until(p, () => window.S3.g.ui.activity.items[1].state !== 'wait');
  assert.ok((await st(p, 'hits')).hits >= 1);
});
assert.deepEqual(p.errors, []); await p.context().close();

const m = await open('shipwreck', 1, { size: '390x700', touch: true });
await check('hush answers a touch button', async () => {
  await reach(m, 'q-hush');
  const act = await until(m, () => { const s = window.S3.g.ui.activity; return s.live >= 0 && s.acts[s.live]; });
  const box = await m.locator(`#pads [data-act="${act}"]`).boundingBox(); assert.ok(box, 'button shown');
  await m.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await until(m, () => window.S3.g.ui.activity.hits === 1, 5000);
});
await m.evaluate(() => window.S3.play('showtime', 0)); await until(m, () => window.S3.g?.chapter?.id === 'showtime' && window.S3.g.state === 'play' && !window.S3.g.loading);
await check('spotlight follows a finger', async () => {
  await reach(m, 'q-spot');
  const cdp = await m.context().newCDPSession(m);
  const at = () => m.evaluate(() => { const s = window.S3.g.ui.activity, t = s?.live?.()[0]; if (!t) return null; const [x, y] = s.scr(t); return { x: (x / 2 + 0.5) * innerWidth, y: (0.5 - y / 2) * innerHeight }; });
  let q = await at(); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [q] });
  for (let i = 0; i < 200 && (q = await at()); i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [q] }); await sleep(80); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  assert.equal(q, null);
});
await m.evaluate(() => window.S3.play('pirates', 1)); await until(m, () => window.S3.g?.chapter?.id === 'pirates' && window.S3.g.state === 'play' && !window.S3.g.loading);
await check('dodge answers the touch stick', async () => {
  await reach(m, 'q-dodge');
  const cdp = await m.context().newCDPSession(m), { lane } = await st(m, 'lane');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 80, y: 560 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 130, y: 560 }] });
  await until(m, new Function(`return window.S3.g.ui.activity.lane > ${lane}`), 5000);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
});
assert.deepEqual(m.errors, []);
await b.close(); srv.close(); process.exit(failed ? 1 : 0);
