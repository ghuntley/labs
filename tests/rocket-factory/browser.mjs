// Real input end to end against an empty local serve-realtime:
// desktop mouse + keyboard with save/resume, offline touch, two-profile co-op, capture hook.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.ROCKET_URL || 'http://localhost:8766/games/rocket-factory/';
assert.equal(new URL(url).hostname, 'localhost');
const only = process.env.ONLY;
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];

async function open({ mobile, offline, query = '', ctx } = {}) {
  ctx ||= await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1100, height: 680 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (/Shader Error|GL_INVALID|WebGLProgram|CONTEXT_LOST/.test(m.text()) || (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text()))) errors.push(m.text()); });
  if (offline) await page.route('**/sdk/labs.js', (r) => r.abort());
  await page.goto(url + query);
  return page;
}
const wait = (p, fn, arg, timeout = 60000) => p.waitForFunction(fn, arg, { timeout, polling: 100 });
const hud = (p) => p.evaluate(() => ({ ...document.getElementById('hud').dataset }));
const until = (p, test, arg) => wait(p, new Function('a', `const h = document.getElementById('hud').dataset; return ${test};`), arg);
const screen = (p, s) => wait(p, (s) => document.body.dataset.screen === s, s);
const lesson = (p) => p.evaluate(() => window.rocketProbe.lesson());
const at = (p, [x, z], y = 0) => p.evaluate(([x, z, y]) => window.rocketProbe.screen(x, z, y), [x, z, y]);
const settle = (p) => p.evaluate(() => new Promise((res) => {
  let prev = '', same = 0;
  const f = () => { const c = window.rocketProbe.cam(), k = [c.x, c.z, c.dist, c.yaw].map((v) => v.toFixed(1)).join(); same = k === prev ? same + 1 : 0; prev = k; same > 4 ? res() : requestAnimationFrame(f); };
  f();
}));
const isLesson = (p, id) => until(p, 'h.lesson === a', id);

async function desktop() {
  const p = await open();
  await screen(p, 'title');
  await p.click('#play');
  await screen(p, 'play');
  await p.keyboard.press('Home');
  await p.click('#tool-drill');
  await settle(p);
  // invalid placement is refused
  const hubPos = await p.evaluate(() => window.rocketProbe.hub());
  let s = await at(p, [hubPos.x + 5, hubPos.z + 14]);
  await p.mouse.click(s.x, s.y);
  await p.waitForSelector('.toast.bad');
  assert.equal((await hud(p)).machines, '0');
  for (const [tool, next] of [['drill', 'smelter'], ['smelter', 'link1']]) {
    if (tool !== 'drill') await p.keyboard.press('Digit3');
    s = await at(p, (await lesson(p)).at);
    await p.mouse.move(s.x, s.y); await p.mouse.click(s.x, s.y);
    await isLesson(p, next);
  }
  // undo and redo by hand
  await p.keyboard.press('KeyZ'); await isLesson(p, 'smelter');
  await p.keyboard.press('Digit3'); await p.keyboard.press('Enter'); await p.keyboard.press('Enter');
  await isLesson(p, 'link1');
  for (const next of ['link2', 'wait']) {
    const l = await lesson(p), a = await at(p, l.from, 0.5), b = await at(p, l.to, 0.5);
    await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move(b.x, b.y, { steps: 8 }); await p.mouse.up();
    await isLesson(p, next);
  }
  // inspect, pan, zoom
  const [m] = await p.evaluate(() => window.rocketProbe.machines());
  s = await at(p, [m.x, m.z], 0.5);
  await p.mouse.click(s.x, s.y);
  await p.waitForSelector('#inspect:not([hidden])');
  assert.match(await p.textContent('#inspect h3'), /Drill/);
  await p.keyboard.press('Escape');
  const c0 = await p.evaluate(() => window.rocketProbe.cam());
  await p.mouse.move(700, 450); await p.mouse.down({ button: 'right' }); await p.mouse.move(600, 400, { steps: 5 }); await p.mouse.up({ button: 'right' });
  await p.mouse.wheel(0, 300); await settle(p);
  const c1 = await p.evaluate(() => window.rocketProbe.cam());
  assert.ok(c1.dist > c0.dist && Math.abs(c1.x - c0.x) > 0.5);
  await p.click('#boost');
  await p.keyboard.press('KeyF'); await p.keyboard.press('KeyF');
  await until(p, "h.phase === '1'");
  await p.click('#goal-list li:nth-child(2)');
  await p.waitForSelector('#g-auto');
  assert.match(await p.textContent('#guide-title'), /circuit/);
  await p.click('#g-close');
  await p.click('#hint'); await p.click('#g-auto');
  await until(p, '+h.machines > 2');
  await p.click('#btn-codex'); await p.waitForSelector('#panel[open] .recipe-line'); await p.keyboard.press('Escape');
  const before = await hud(p);
  await p.click('#btn-menu'); await p.click('#m-quit');
  await screen(p, 'title');
  await p.reload(); await screen(p, 'title');
  assert.equal(await p.textContent('#play-label'), 'Continue');
  await p.waitForSelector('#labs-open');
  await p.click('#play'); await screen(p, 'play');
  const after = await hud(p);
  assert.equal(after.phase, '1'); assert.equal(after.machines, before.machines); assert.equal(after.belts, before.belts);
  await p.context().close();
  console.log('desktop: lesson, refusal, undo, keyboard build, drag belts, inspect, camera, phase 2, foreman, save and resume ok');
}

async function touch() {
  const p = await open({ mobile: true, offline: true });
  const cdp = await p.context().newCDPSession(p);
  const T = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type: 'touch' + type, touchPoints: pts.map((q, id) => ({ x: q.x, y: q.y, id })) });
  const swipe = async (a, b) => { await T('Start', a); for (let i = 1; i <= 10; i++) await T('Move', { x: a.x + ((b.x - a.x) * i) / 10, y: a.y + ((b.y - a.y) * i) / 10 }); await p.waitForTimeout(150); await T('End'); };
  await screen(p, 'title');
  // co-op degrades gracefully offline
  await p.tap('#coop'); await p.waitForSelector('#g-leave'); await p.tap('#g-leave'); await screen(p, 'title');
  // settings scroll and toggle
  await p.tap('#open-settings');
  await p.tap('#s-muted');
  assert.equal(await p.getAttribute('#s-muted', 'aria-pressed'), 'false');
  const box = await p.locator('#panel-body').boundingBox();
  await T('Start', { x: box.x + 30, y: box.y + box.height - 40 });
  for (let i = 1; i <= 8; i++) await T('Move', { x: box.x + 30, y: box.y + box.height - 40 - i * 40 });
  await T('End');
  await wait(p, () => document.getElementById('panel-body').scrollTop > 0);
  await p.tap('#panel-close');
  await p.tap('#play'); await screen(p, 'play');
  await p.tap('#tool-drill'); await p.tap('#c-rot'); await p.tap('#c-rot'); await p.tap('#c-rot'); await p.tap('#c-rot');
  await p.tap('#c-ok'); await isLesson(p, 'smelter');
  await p.tap('#g-tool'); await settle(p);
  let s = await at(p, (await lesson(p)).at);
  await p.touchscreen.tap(s.x, s.y); await isLesson(p, 'link1');
  await p.tap('#tool-belt');
  let l = await lesson(p);
  await swipe(await at(p, l.from, 0.5), await at(p, l.to, 0.5));
  await isLesson(p, 'link2');
  await p.tap('#g-tool'); await settle(p);
  l = await lesson(p); s = await at(p, l.to, 0.5);
  await p.touchscreen.tap(s.x, s.y); await isLesson(p, 'wait');
  // one-finger pan and two-finger pinch
  const c0 = await p.evaluate(() => window.rocketProbe.cam());
  await swipe({ x: 200, y: 560 }, { x: 260, y: 500 }); await settle(p);
  const c1 = await p.evaluate(() => window.rocketProbe.cam());
  assert.ok(Math.hypot(c1.x - c0.x, c1.z - c0.z) > 0.5, 'pan');
  await T('Start', { x: 150, y: 450 }, { x: 240, y: 450 });
  for (let i = 1; i <= 8; i++) await T('Move', { x: 150 - i * 10, y: 450 }, { x: 240 + i * 10, y: 450 });
  await T('End'); await settle(p);
  const c2 = await p.evaluate(() => window.rocketProbe.cam());
  assert.ok(c2.dist < c1.dist * 0.8, 'pinch');
  assert.equal(await p.evaluate(() => visualViewport.scale), 1);
  assert.ok(Math.abs(c2.yaw - c1.yaw) < 1e-6);
  const ring = (a) => [0, Math.PI].map((o) => ({ x: 195 + Math.cos(a + o) * 90, y: 450 + Math.sin(a + o) * 90 }));
  await T('Start', ...ring(0));
  for (let i = 1; i <= 10; i++) await T('Move', ...ring(i * 0.08));
  await T('End'); await settle(p);
  assert.ok((await p.evaluate(() => window.rocketProbe.cam())).yaw > 0.3, 'twist');
  // cancelled touch places nothing
  await p.tap('#tool-smelter');
  await T('Start', { x: 200, y: 400 }); await T('Cancel');
  assert.equal((await hud(p)).machines, '2');
  await p.tap('#c-cancel');
  await until(p, '+h.goal > 0');
  for (const vp of [{ width: 844, height: 390 }, { width: 390, height: 844 }]) {
    await p.setViewportSize(vp); await p.waitForTimeout(500);
    for (const id of ['btn-menu', 'tool-drill', 'tool-remove', 'goals-head', 'power', 'boost']) {
      const r = await p.locator('#' + id).boundingBox();
      assert.ok(r && r.x >= 0 && r.y >= 0 && r.x + r.width <= vp.width + 1 && r.y + r.height <= vp.height + 1 && r.height >= 43.5, `${id} in ${vp.width}x${vp.height}`);
    }
  }
  await p.context().close();
  console.log('touch: offline fallback, settings scroll, tap-to-build, drag and tap belts, pan, pinch, cancel, rotation ok');
}

async function crew() {
  const a = await open(), b = await open();
  for (const p of [a, b]) { await screen(p, 'title'); await p.click('#coop'); }
  for (const p of [a, b]) await until(p, "h.crew === '2'");
  await a.click('#tool-drill'); await settle(a);
  let s = await at(a, (await lesson(a)).at);
  await a.mouse.move(s.x, s.y); await a.mouse.click(s.x, s.y);
  await until(b, "h.machines === '1'");
  await b.waitForSelector('#tags .peer');
  await isLesson(b, 'smelter');
  await b.click('#tool-smelter'); await settle(b);
  s = await at(b, (await lesson(b)).at);
  await b.mouse.move(s.x, s.y); await b.mouse.click(s.x, s.y);
  await isLesson(a, 'link1');
  for (const [p, next] of [[a, 'link2'], [b, 'wait']]) {
    await isLesson(p, next === 'link2' ? 'link1' : 'link2');
    await p.click('#g-tool'); await settle(p);
    s = await at(p, (await lesson(p)).to, 0.5);
    await p.mouse.move(s.x, s.y); await p.mouse.click(s.x, s.y);
    await isLesson(a, next); await isLesson(b, next);
  }
  await a.mouse.move(550, 400); await a.keyboard.press('KeyP');
  await b.waitForSelector('#tags .say');
  await until(a, '+h.goal >= 2'); await until(b, '+h.goal >= 2');
  assert.equal((await hud(a)).belts, (await hud(b)).belts);
  // A third profile drops into the running factory.
  const c = await open(); await screen(c, 'title'); await c.click('#coop');
  await until(c, "h.crew === '3' && h.machines === '2'");
  await c.click('#crew'); await c.click('#crew-leave'); await screen(c, 'title');
  await until(a, "h.crew === '2'");
  // Solo saves are untouched by co-op.
  await b.click('#btn-menu'); await b.click('#m-quit'); await screen(b, 'title');
  assert.equal(await b.textContent('#play-label'), 'Start building');
  await until(a, "h.crew === '1'");
  for (const p of [a, b, c]) await p.context().close();
  console.log('co-op: shared building, cursors, pings, shared progress, hot join and leave ok');
}

async function finale() {
  const p = await open({ query: '?demo=5' });
  await screen(p, 'play');
  await p.click('#launch'); await screen(p, 'launch');
  await wait(p, () => document.getElementById('count').textContent.length > 0);
  await p.click('#skip'); await screen(p, 'results');
  assert.equal(await p.locator('#stats dd').count(), 4);
  await p.click('#keep'); await screen(p, 'play');
  await until(p, "h.phase === '5' && h.launches === '1'");
  await p.context().close();
  const t = await open({ query: '?trailer=1&q=low' });
  await wait(t, () => !!window.__ROCKET_TRAILER__);
  const r = await t.evaluate(() => { const T = window.__ROCKET_TRAILER__; T.scene(1); const n = T.state().machines.length; T.build(0, 0.1); T.skip(2); T.step(); const built = T.state().machines.length - n; T.launch(20); return { built, t: T.step(0.5).launch }; });
  assert.ok(r.built > 0 && Math.abs(r.t - 20.5) < 0.01);
  await t.context().close();
  console.log('finale: launch, skip, results, free play and capture hook ok');
}

try {
  for (const [name, fn] of Object.entries({ desktop, touch, crew, finale })) if (!only || only === name) await fn();
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
