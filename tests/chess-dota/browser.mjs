// End-to-end checks with real input against serve-realtime:
// node tests/chess-dota/browser.mjs   (CHROME, playwright-core on NODE_PATH, GAMBIT_URL, ONLY=desktop|ladder|touch|online|capture, SHOTS=dir)
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.GAMBIT_URL || 'http://localhost:8766/games/chess-dota/';
const only = process.env.ONLY, shots = process.env.SHOTS;
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];

async function open({ mobile, offline, q = '?q=min', save, hook } = {}) {
  const ctx = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 760 } });
  const p = await ctx.newPage();
  if (save) await p.addInitScript(d => { if (!localStorage.getItem('labs.chess-dota.auto-v1')) localStorage.setItem('labs.chess-dota.auto-v1', JSON.stringify({ data: d, rev: 'local:0', dirty: true })); }, save);
  p.on('pageerror', e => errors.push(String(e.stack || e)));
  p.on('console', m => { if (/Shader Error|GL_INVALID|WebGLProgram/.test(m.text()) || (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text()))) errors.push(m.text()); });
  if (offline) await p.route('**/sdk/labs.js', r => r.abort());
  // lets a check end a real, saved match early
  if (hook) await p.route('**/chess-dota/js/main.js', async r => { const res = await r.fetch(); await r.fulfill({ response: res, body: (await res.text()) + '\nwindow.__app = app;' }); });
  await p.goto(url + q);
  return p;
}
const wait = (p, fn, arg, timeout = 45000) => p.waitForFunction(fn, arg, { timeout, polling: 100 });
const screen = (p, s) => wait(p, s => document.body.dataset.screen === s, s);
const hud = (p, expr, arg) => wait(p, new Function('a', `const h = document.getElementById('hud').dataset; return ${expr};`), arg);
const data = p => p.evaluate(() => ({ ...document.getElementById('hud').dataset }));
const info = p => p.evaluate(() => gambitProbe.info());
const at = (p, x, z) => p.evaluate(([x, z]) => gambitProbe.at(x, z), [x, z]);
const shot = (p, n) => shots && p.screenshot({ path: `${shots}/${n}.png` });
const frames = p => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
const moved = (p, from, d = 1.5) => wait(p, ([x, z, d]) => { const i = gambitProbe.info(); return Math.hypot(i.x - x, i.z - z) > d; }, [from.x, from.z, d]);
const mid = async (p, sel) => { const r = await p.locator(sel).boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
const leave = async (p, how = 'click') => { await p[how]('#h-menu'); await p[how]('#p-quit'); await p[how]('#p-quit'); await screen(p, 'title'); };

async function desktop() {
  const p = await open();
  await screen(p, 'title');
  await p.click('#hero-2'); assert.match(await p.textContent('#hero-info'), /Castellan/);
  await p.click('.kitb[data-i="3"]'); assert.match(await p.textContent('#kit-info'), /Seventh Rank/);
  assert.match(await p.textContent('#play-sub'), /Rook vs Bramble · 3\+2/);
  // later rivals are locked
  await p.click('#rung-3', { force: true }); assert.match(await p.textContent('#record'), /locked/);
  assert.equal(await p.textContent('#rival-name'), 'Bramble');
  await p.click('#m-ladder'); assert.equal(await p.locator('.step').count(), 8); assert.equal(await p.locator('.step.locked').count(), 7);
  await p.click('#lad-jump'); await p.click('#op-2', { force: true }); assert.equal(await p.getAttribute('#op-0', 'aria-checked'), 'true');
  await shot(p, 'ladder'); await p.click('#panel-close');
  // settings persist and keys rebind
  await p.click('#m-settings');
  await p.click('.keyrow[data-a=buy]'); await p.keyboard.press('KeyY');
  assert.equal(await p.textContent('.keyrow[data-a=buy] kbd'), 'Y');
  await p.fill('#set-shake', '0'); await shot(p, 'settings');
  await p.keyboard.press('Escape'); await p.waitForSelector('#panel', { state: 'hidden' });
  await p.click('#m-help'); await shot(p, 'help'); await p.click('#panel-close');

  await p.click('#play'); await screen(p, 'play');
  await p.waitForSelector('#guide:not([hidden])');
  let i = await info(p); assert.equal(i.type, 2); assert.equal(i.heroes.length, 6);
  assert.equal(i.stage, 0); assert.equal(i.heroes[3].name, 'Bramble');
  await wait(p, () => gambitProbe.info().clock[0] < 179); assert.match(await p.textContent('#clock-a'), /^[12]:\d\d$/);
  await frames(p);
  // click to move, arrows to steer
  let s = await at(p, i.x, i.z - 5); await p.mouse.click(s.x, s.y); await moved(p, i, 3);
  i = await info(p); await p.keyboard.down('ArrowRight'); await moved(p, i, 1); await p.keyboard.up('ArrowRight');
  await p.keyboard.press('KeyS');
  // abilities and gambit
  await p.keyboard.press('KeyQ'); await hud(p, "+h.casts === 1");
  await wait(p, () => document.getElementById('ab-0').classList.contains('cool'));
  await p.keyboard.press('KeyR'); await wait(p, () => /level 5/.test(document.getElementById('toasts').textContent));
  i = await info(p); s = await at(p, i.x, i.z - 4); await p.mouse.move(s.x, s.y); await p.keyboard.press('Space');
  await hud(p, '+h.gambits === 1'); await moved(p, i, 2);
  // shop
  await p.keyboard.press('KeyB'); await p.waitForSelector('#shop');
  await p.click('#buy-salve'); await p.click('#buy'); await hud(p, "h.items === '1'");
  await shot(p, 'shop');
  await p.click('#buy-salve'); await p.click('#it-0'); await p.click('#sell'); await hud(p, "h.items === '0'");
  await p.keyboard.press('Escape'); await p.waitForSelector('#shop', { state: 'hidden' });
  await p.keyboard.down('Tab'); await p.waitForSelector('#scores'); assert.equal(await p.locator('#scores tbody tr').count(), 6); await p.keyboard.up('Tab');
  await p.keyboard.press('KeyG'); await wait(p, () => gambitProbe.info().stats.pings === 1);
  // camera
  const d0 = (await info(p)).cam.d; await p.mouse.move(640, 300); await p.mouse.wheel(0, 200); await wait(p, d => gambitProbe.info().cam.d > d, d0);
  await p.click('#minimap'); await wait(p, () => gambitProbe.info().free); await p.keyboard.press('KeyC'); await wait(p, () => !gambitProbe.info().free);
  await p.keyboard.press('KeyF'); await wait(p, () => { const i = gambitProbe.info(); return Math.hypot(i.x - i.home.x, i.z - i.home.z) < 1; });
  // pause freezes the clock
  await p.keyboard.press('Escape'); await screen(p, 'pause');
  const t0 = await info(p); await p.waitForTimeout(500); assert.equal((await info(p)).t, t0.t); assert.deepEqual((await info(p)).clock, t0.clock);
  await p.click('#resume'); await screen(p, 'play');
  await leave(p);
  await p.reload(); await screen(p, 'title');
  assert.equal(await p.getAttribute('#hero-2', 'aria-checked'), 'true');
  await p.context().close();

  // fighting, quick buy, talents
  const r = await open({ q: '?q=min&quick=1' });
  await screen(r, 'title'); await r.click('#play'); await screen(r, 'play');
  await r.click('#quick'); await hud(r, '+h.buys === 1');
  await frames(r);
  const f = (await r.evaluate(() => gambitProbe.foes()))[0];
  await r.mouse.click(f.sx, f.sy, { button: 'right' }); await hud(r, '+h.attacks >= 1');
  await r.click('#ab-2'); await hud(r, '+h.casts === 1');
  await r.click('#ab-0'); await wait(r, () => gambitProbe.info().aim === 0); await r.mouse.click(640, 250); await hud(r, '+h.casts === 2');
  await r.keyboard.press('KeyT'); await hud(r, '+h.buys === 2');
  await r.context().close();

  // a full (shortened) match through to the results and back
  const q = await open({ q: '?q=min&quick=1&auto=1&speed=4' });
  await screen(q, 'title'); await q.click('#play'); await screen(q, 'play');
  await wait(q, () => document.body.dataset.screen === 'results', null, 120000);
  assert.equal(await q.textContent('#results h1'), 'Victory'); assert.equal(await q.locator('#results tbody tr').count(), 6);
  assert.match(await q.textContent('#r-unlock'), /Tamsin unlocked/); assert.match(await q.textContent('#r-again'), /Tamsin/);
  await shot(q, 'results');
  await q.click('#r-again'); await screen(q, 'play'); await hud(q, '+h.t < 40 && +h.stage === 1');
  await q.context().close();
  console.log('desktop ok');
}

async function ladder() {
  // flagging loses and does not advance
  const f = await open({ q: '?q=min&quick=flag&speed=2' });
  await screen(f, 'title'); await f.click('#play'); await screen(f, 'play');
  await f.waitForSelector('#clk-a.low'); assert.match(await f.textContent('#clock-a'), /^0:\d\d\.\d$/);
  await wait(f, () => document.body.dataset.screen === 'results');
  assert.equal(await f.textContent('#results h1'), 'Defeat'); assert.match(await f.textContent('#r-how'), /ran out of time/);
  assert.equal(await f.textContent('#r-ca'), '0:00.0'); assert.equal(await f.textContent('#r-again'), 'Try again');
  await shot(f, 'flagged');
  await f.click('#r-menu'); await screen(f, 'title');
  assert.equal(await f.getAttribute('#title', 'data-rung'), '0');
  await f.context().close();

  // saved progress survives a reload, opens rematches and openings
  const save = { best: 4000, wins: 2, games: 3, live: 0, kills: 9, mates: 3, rung: 2, stars: [3, 2, 0, 0, 0, 0, 0, 0], rating: 1200, rated: 0 };
  const p = await open({ save });
  await screen(p, 'title'); await p.waitForSelector('#labs-open');
  assert.equal(await p.textContent('#rival-name'), 'Fenwick');
  await p.click('#rung-0'); assert.equal(await p.textContent('#rival-name'), 'Bramble');
  await p.click('#m-ladder'); await p.click('#op-2'); await shot(p, 'ladder-saved');
  await p.click('#go-2'); await screen(p, 'play');
  const i = await info(p); assert.equal(i.stage, 2); assert.equal(i.charges, 4, 'King’s Gambit adds a charge to the Knight’s three');
  await p.keyboard.press('Escape'); await screen(p, 'pause'); assert.match(await p.textContent('#pause-kit'), /Hustle/);
  await p.click('#p-quit'); await p.click('#p-quit'); await screen(p, 'title');
  await p.reload(); await screen(p, 'title'); await p.waitForSelector('#labs-open');
  assert.match(await p.textContent('#play-sub'), /Fenwick.*King’s Gambit/);
  await p.click('#m-live'); assert.match(await p.textContent('#live-rating'), /1200/);
  await p.context().close();

  // a record from before the ladder still loads
  const o = await open({ save: { best: 9000, wins: 2, games: 3, live: 1, kills: 30, mates: 5 }, offline: true });
  await screen(o, 'title'); assert.match(await o.textContent('#record'), /2 wins in 3/); assert.equal(await o.textContent('#rival-name'), 'Bramble');
  await o.context().close();

  // a real win is written through the shared save slot, migrating an old record
  const w = await open({ save: { best: 9000, wins: 2, games: 3, live: 1, kills: 30, mates: 5 }, hook: true });
  await screen(w, 'title'); await w.waitForSelector('#labs-open');
  await w.click('#play'); await screen(w, 'play');
  await w.evaluate(() => { const g = __app.game, k = g.s.sim.kings[1]; g.s.sim.expose(k); k.fall = 1.45; g.s.sim.step(); g.s.snap(); g.s.dirty = true; });
  await screen(w, 'results'); assert.match(await w.textContent('#r-unlock'), /Tamsin unlocked/);
  await wait(w, () => JSON.parse(localStorage.getItem('labs.chess-dota.auto-v1')).data.rung === 1);
  await w.waitForTimeout(800);
  await w.reload(); await screen(w, 'title'); await w.waitForSelector('#labs-open');
  assert.equal(await w.textContent('#rival-name'), 'Tamsin'); assert.match(await w.textContent('#record'), /3 wins in 4/);
  await w.context().close();
  console.log('ladder ok');
}

async function touch() {
  const p = await open({ mobile: true, offline: true, q: '?q=min&quick=calm&guide=1' });
  const cdp = await p.context().newCDPSession(p);
  const T = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type: 'touch' + type, touchPoints: pts.map((q, id) => ({ x: q.x, y: q.y, id })) });
  const drag = async (a, b, n = 8) => { for (let i = 1; i <= n; i++) { await T('Move', { x: a.x + (b.x - a.x) * i / n, y: a.y + (b.y - a.y) * i / n }); await p.waitForTimeout(16); } };
  const tap = async (x, y) => { await T('Start', { x, y }); await p.waitForTimeout(40); await T('End'); await p.waitForTimeout(80); };
  await screen(p, 'title');
  await p.tap('#hero-2'); assert.match(await p.textContent('#hero-info'), /Rook/);
  await p.tap('#m-ladder'); await p.waitForSelector('#go-0'); await shot(p, 'touch-ladder'); await p.tap('#panel-close');
  // offline private play explains itself
  await p.tap('#m-private'); await p.tap('#pv-code'); await p.keyboard.type('abc'); assert.equal(await p.inputValue('#pv-code'), 'abc');
  await p.tap('#pv-join'); assert.match(await p.textContent('#pv-err'), /eight/);
  await p.tap('#pv-create'); await screen(p, 'lobby'); await p.waitForSelector('#l-ai:not([hidden])'); await p.tap('#l-cancel'); await screen(p, 'title');
  // native scrolling
  await p.tap('#m-settings');
  const box = await p.locator('#panel-body').boundingBox();
  await T('Start', { x: box.x + 20, y: box.y + box.height - 30 }); await drag({ x: box.x + 20, y: box.y + box.height - 30 }, { x: box.x + 20, y: box.y + box.height - 380 }, 10); await T('End');
  await wait(p, () => document.getElementById('panel-body').scrollTop > 0);
  await p.tap('#panel-close');

  await p.tap('#play'); await screen(p, 'play'); await frames(p);
  await shot(p, 'touch');
  // stick and an ability at the same time
  let i = await info(p);
  const st = await mid(p, '#stick'), ab = await mid(p, '#ab-0'), held = { x: st.x, y: st.y + 50 };
  await T('Start', st); await drag(st, held, 4); await moved(p, i, 1);
  await T('Start', held, ab); await p.waitForTimeout(60); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ ...ab, id: 1 }] });
  await hud(p, '+h.casts === 1');
  i = await info(p); await moved(p, i, 1);
  await T('End'); await p.waitForTimeout(300);
  i = await info(p); await p.waitForTimeout(400); const j = await info(p);
  assert.ok(Math.hypot(i.x - j.x, i.z - j.z) < 0.6, 'releasing the stick stops');
  // drag to aim, then cancel
  const g = await mid(p, '#ab-4');
  await T('Start', g); await drag(g, { x: g.x - 20, y: g.y - 60 }); await wait(p, () => gambitProbe.info().aim === 4);
  await shot(p, 'touch-aim');
  const c = await mid(p, '#cancel'); await drag({ x: g.x - 20, y: g.y - 60 }, c, 4); await T('End'); await p.waitForTimeout(200);
  assert.equal((await data(p)).gambits, '0');
  await T('Start', g); await drag(g, { x: g.x, y: g.y - 70 }); await T('End'); await hud(p, '+h.gambits === 1');
  // tap the ground to walk
  await p.waitForTimeout(500); const d1 = await data(p);
  await tap(150, 420); await hud(p, '+h.moves + +h.attacks > a', +d1.moves + +d1.attacks);
  // cancelled touch does nothing
  const n0 = (await data(p)).moves; await T('Start', { x: 150, y: 450 }); await T('Cancel'); await p.waitForTimeout(200); assert.equal((await data(p)).moves, n0);
  // drag pans, pinch zooms
  await T('Start', { x: 200, y: 420 }); await drag({ x: 200, y: 420 }, { x: 260, y: 500 }); await T('End');
  await wait(p, () => gambitProbe.info().free);
  const d0 = (await info(p)).cam.d;
  await T('Start', { x: 150, y: 480 }, { x: 240, y: 480 });
  for (let k = 1; k <= 8; k++) await T('Move', { x: 150 - k * 8, y: 480 }, { x: 240 + k * 8, y: 480 });
  await T('End'); await wait(p, d => gambitProbe.info().cam.d < d * 0.8, d0);
  assert.equal(await p.evaluate(() => visualViewport.scale), 1);
  await p.tap('#h-center'); await wait(p, () => !gambitProbe.info().free);
  // shopping by touch
  await p.tap('#quick'); await hud(p, '+h.buys === 1');
  await p.tap('#shopbtn'); await p.tap('#buy-salve'); await shot(p, 'touch-shop'); await p.tap('#buy'); await hud(p, '+h.items === 2'); await p.tap('#shop-x');
  await p.tap('#it-1'); await hud(p, '+h.items === 1');
  for (const vp of [{ width: 390, height: 844 }, { width: 844, height: 390 }, { width: 360, height: 640 }, { width: 667, height: 375 }]) {
    await p.setViewportSize(vp); await p.waitForTimeout(400);
    const boxes = {};
    for (const id of ['h-menu', 'minimap', 'ab-0', 'ab-1', 'ab-2', 'ab-3', 'ab-4', 'atk', 'atk2', 'recall', 'shopbtn', 'hero-card', 'top']) {
      const r = await p.locator('#' + id).boundingBox(); boxes[id] = r;
      assert.ok(r && r.x >= -1 && r.y >= -1 && r.x + r.width <= vp.width + 1 && r.y + r.height <= vp.height + 1, `${id} inside ${vp.width}x${vp.height}: ${JSON.stringify(r)}`);
    }
    const ids = Object.keys(boxes);
    for (let a = 0; a < ids.length; a++) for (let b = a + 1; b < ids.length; b++) {
      const A = boxes[ids[a]], B = boxes[ids[b]], ox = Math.min(A.x + A.width, B.x + B.width) - Math.max(A.x, B.x), oy = Math.min(A.y + A.height, B.y + B.height) - Math.max(A.y, B.y);
      assert.ok(ox < 12 || oy < 12, `${ids[a]} overlaps ${ids[b]} at ${vp.width}x${vp.height}`);
    }
    await shot(p, `touch-${vp.width}`);
  }
  await p.context().close();
  console.log('touch ok');
}

async function online() {
  const a = await open(), b = await open({ mobile: true });
  for (const p of [a, b]) { await screen(p, 'title'); await p.waitForSelector('#labs-open'); }
  await a.click('#hero-0'); await b.tap('#hero-3');
  // public court: play starts at once, then the hub takes over
  await a.click('#m-live'); await a.click('#live-coop'); await screen(a, 'play'); await hud(a, "h.online === '1'");
  await b.tap('#m-live'); await b.tap('#live-coop'); await hud(b, "h.online === '1' && h.humans === '2'"); await hud(a, "h.humans === '2'");
  let ia = await info(a), ib = await info(b);
  assert.equal(ia.team, ib.team); assert.equal(ia.type, 0); assert.equal(ib.type, 3);
  assert.equal(ia.heroes.filter(h => h.bot).length, 4);
  assert.match(await a.textContent('#net'), /2 players/);
  assert.deepEqual(ia.base, [180, 180]); assert.equal(ia.stage, -1);
  await wait(b, () => gambitProbe.info().clock[0] < 179.5);
  // movement predicted here and seen there
  const fwd = ia.team ? 1 : -1;
  await frames(a);
  let s = await at(a, ia.x, ia.z + fwd * 5); await a.mouse.click(s.x, s.y, { button: 'right' });
  await moved(a, ia, 2.5);
  await wait(b, ([me, x, z]) => { const h = gambitProbe.info().heroes[me]; return Math.hypot(h.x - x, h.z - z) > 2; }, [ia.me, ia.sx, ia.sz]);
  // orders through the hub
  await a.keyboard.press('KeyE'); await wait(a, () => gambitProbe.info().cds[2] > 0);
  await b.tap('#ab-2'); await wait(b, () => gambitProbe.info().cds[2] > 0);
  await a.keyboard.press('KeyB'); await a.click('#buy-salve'); await a.click('#buy'); await hud(a, '+h.items >= 1'); await a.keyboard.press('Escape');
  ia = await info(a); s = await at(a, ia.x + 2, ia.z + fwd * 4); await a.mouse.move(s.x, s.y); await a.keyboard.press('Space');
  await hud(a, '+h.gambits === 1'); await moved(a, ia, 1.5);
  await wait(a, () => { const i = gambitProbe.info(); return Math.hypot(i.x - i.sx, i.z - i.sz) < 0.5; });
  await a.keyboard.press('KeyG'); await wait(b, () => /Attack here/.test(document.getElementById('toasts').textContent));
  await shot(a, 'online-a'); await shot(b, 'online-b');
  // switching sides early on
  if ((await info(b)).t < 25) { await b.tap('#h-menu'); await b.tap('#p-side'); await hud(b, `+h.team !== a`, ib.team); await screen(b, 'play'); }
  await leave(b, 'tap'); await hud(a, "h.humans === '1'");
  await leave(a);
  // private court by code, rival sides
  await a.click('#m-private'); await a.click('#pv-create');
  await wait(a, () => document.getElementById('l-code').textContent.length === 8);
  const code = await a.textContent('#l-code');
  await b.tap('#m-private'); await b.fill('#pv-code', code.toLowerCase()); await b.tap('#pv-join');
  await a.waitForSelector('#l-start:not([disabled])'); await a.click('#mode-vs'); await shot(a, 'lobby'); await a.click('#l-start');
  await Promise.all([hud(a, "h.online === '1'"), hud(b, "h.online === '1'")]);
  ia = await info(a); ib = await info(b); assert.notEqual(ia.team, ib.team);
  await wait(b, t => gambitProbe.info().t > t + 1, ib.t);
  await b.tap('#ab-2'); await wait(b, () => gambitProbe.info().cds[2] > 0);
  assert.equal(ia.stage, -1);
  await leave(b, 'tap'); await hud(a, "h.humans === '1'"); await leave(a);
  // private court on one side against a ladder rival
  await a.click('#m-private'); await a.click('#pv-create');
  await wait(a, () => document.getElementById('l-code').textContent.length === 8);
  await b.tap('#m-private'); await b.fill('#pv-code', await a.textContent('#l-code')); await b.tap('#pv-join');
  await a.waitForSelector('#l-start:not([disabled])'); await a.selectOption('#l-pick', '-1'); await a.selectOption('#l-pick', '0'); await shot(a, 'lobby-coop'); await a.click('#l-start');
  await Promise.all([hud(a, "h.online === '1' && h.stage === '0'"), hud(b, "h.online === '1' && h.stage === '0'")]);
  ia = await info(a); ib = await info(b); assert.equal(ia.team, ib.team); assert.equal(ib.heroes[3].name, 'Bramble');
  await leave(b, 'tap'); await leave(a);
  await a.context().close(); await b.context().close();
  console.log('online ok');
}

async function capture() {
  const grab = async () => {
    const p = await open({ q: '?trailer=1&q=low' });
    await wait(p, () => !!window.__TRAILER__);
    const r = await p.evaluate(() => {
      const T = window.__TRAILER__; T.reset({ seed: 3, stage: true, lvl: 6, picks: ['knight', 'rook', 'queen', 'bishop', 'pawn', 'rook'] });
      T.put(0, 19.5, 32); T.put(1, 18, 33); T.put(3, 20.5, 28); T.put(4, 21.5, 28.5);
      T.wave(0, 19.5, 31); T.wave(1, 19.5, 27);
      T.camera({ x: 19.5, z: 30, dist: 20 });
      T.at(0.2, () => T.leap(0, 21.5, 28.5)); T.at(0.5, () => T.cast(1, 3, 21, 28));
      T.skip(1.6); for (let i = 0; i < 3; i++) T.step();
      const out = { ev: T.events().length, pos: T.sim.units.map(u => u.x.toFixed(3)).join(), px: document.getElementById('scene').toDataURL().length };
      const k = T.expose(1, 0.2);
      // check markers survive stepping in and out of check
      T.game.meta.clean = false; T.put(0, k.x + 1, k.z + 4); T.skip(0.4); T.game.v.kings[1].checkers = [T.hero(0).id]; T.game.drawIntent(); T.game.v.kings[1].checkers = []; T.game.drawIntent();
      out.spots = T.game.ckSpots.length; T.game.meta.clean = true;
      T.slay(k.id, 0); T.skip(2);
      out.mate = T.sim.reason === 'mate' && T.scene.corpses.some(c => c.king);
      // the clocks, tempo and a fallen flag through the HUD
      T.reset({ seed: 4, stage: true, hud: true, rival: 2, time: 30, clocks: [12, 90] });
      T.put(0, 19.5, 32); T.put(3, 20.5, 30); T.skip(0.3); T.slay(3, 0); T.skip(0.8); T.step();
      out.tempo = document.getElementById('clk-a').classList.contains('held') && document.querySelectorAll('#clk-a .pop').length > 0;
      T.sim.tempoT = 0; T.clocks(60, 0.5); T.skip(1.5); T.step();
      out.flag = T.sim.reason === 'time' && /Flagged/.test(document.getElementById('finale').textContent);
      const L = T.ladder, d0 = L.record(2), d1 = L.fold(d0, { won: true, stage: 2, reason: 'mate', t: 100, kills: 1, hero: 0 });
      out.ui = /Odile unlocked/.test(L.resultBlock(T.app.portraits, d0, d1, 2, true, 3)) && /Caissa/.test(L.ladderPanel(T.app.portraits, d1, 3, 0));
      return out;
    });
    await p.context().close(); return r;
  };
  const [x, y] = [await grab(), await grab()];
  assert.ok(x.ev > 0); assert.ok(x.px > 10000); assert.ok(x.spots > 0); assert.ok(x.mate, 'the mated King topples'); assert.ok(x.tempo && x.flag && x.ui, JSON.stringify(x)); assert.equal(x.pos, y.pos); assert.equal(x.ev, y.ev);
  console.log('capture ok');
}

try {
  for (const [n, f] of Object.entries({ desktop, ladder, touch, online, capture })) if (!only || only === n) await f();
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
