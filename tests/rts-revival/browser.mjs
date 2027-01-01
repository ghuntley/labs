// End-to-end checks with real input against serve-realtime:
// node tests/rts-revival/browser.mjs   (CHROME, playwright-core on NODE_PATH, CROWN_URL, ONLY=desktop|touch|online|capture)
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.CROWN_URL || 'http://localhost:8766/games/rts-revival/';
const only = process.env.ONLY, shots = process.env.SHOTS;
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];

async function open({ mobile, offline, q = '?q=min' } = {}) {
  const ctx = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 760 } });
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(String(e.stack || e)));
  p.on('console', m => { if (/Shader Error|GL_INVALID|WebGLProgram/.test(m.text()) || (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text()))) errors.push(m.text()); });
  if (offline) await p.route('**/sdk/labs.js', r => r.abort());
  await p.goto(url + q);
  return p;
}
const wait = (p, fn, arg, timeout = 45000) => p.waitForFunction(fn, arg, { timeout, polling: 100 });
const screen = (p, s) => wait(p, s => document.body.dataset.screen === s, s);
const hud = (p, expr, arg) => wait(p, new Function('a', `const h = document.getElementById('hud').dataset; return ${expr};`), arg);
const data = p => p.evaluate(() => ({ ...document.getElementById('hud').dataset }));
const info = p => p.evaluate(() => crownProbe.info());
const units = (p, mine = true) => p.evaluate(m => crownProbe.units(m), mine);
const at = (p, x, z) => p.evaluate(([x, z]) => crownProbe.at(x, z), [x, z]);
const look = async (p, x, z) => { await p.evaluate(([x, z]) => crownProbe.look(x, z), [x, z]); await p.waitForTimeout(250); };
const shot = (p, n) => shots && p.screenshot({ path: `${shots}/${n}.png` });
const frames = p => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));

async function desktop() {
  const p = await open({ q: '?q=min&guide' });
  await screen(p, 'title');
  await p.click('#fac-2'); assert.match(await p.textContent('#fac-info'), /Stormwake/);
  await p.selectOption('#o-level', '0'); await p.selectOption('#o-enemy', '1');
  // settings persist and keys rebind
  await p.click('#m-settings');
  await p.click('.keyrow[data-a=army]'); await p.keyboard.press('KeyJ');
  assert.equal(await p.textContent('.keyrow[data-a=army] kbd'), 'J');
  await p.fill('#set-shake', '0'); await p.dispatchEvent('#set-shake', 'input');
  await shot(p, 'settings');
  await p.keyboard.press('Escape');
  await p.click('#m-help'); await shot(p, 'help'); await p.click('#panel-close');
  await p.click('#m-ladder'); assert.ok(await p.isDisabled('#rung-1')); await shot(p, 'ladder'); await p.click('#panel-close');
  await p.click('#labs-open'); await p.check('#labs-publish');
  await wait(p, () => /Live/.test(document.getElementById('labs-feed').textContent)); await p.click('#labs-close');

  await p.click('#play'); await screen(p, 'play');
  await hud(p, "h.step === 'select'");
  await p.mouse.click(640, 300); // skip the opening sweep
  const i0 = await info(p);
  await look(p, i0.home.x + 4, i0.home.z - 4); await frames(p);
  // refusal before a barracks exists is harmless; locked units lead to the building
  await p.keyboard.press('KeyJ'); await hud(p, "h.sel === '6'");
  await p.keyboard.press('Escape'); await hud(p, "h.sel === '0'");
  // box select
  let army = (await units(p)).filter(u => u.role);
  const xs = army.map(u => u.sx), ys = army.map(u => u.sy);
  await p.mouse.move(Math.min(...xs) - 25, Math.min(...ys) - 25); await p.mouse.down();
  await p.mouse.move(Math.max(...xs) + 25, Math.max(...ys) + 25, { steps: 6 }); await p.mouse.up();
  await hud(p, '+h.sel >= 5');
  // control group
  await p.keyboard.press('Digit1'); await p.keyboard.press('Escape'); await p.keyboard.press('Digit1'); await hud(p, '+h.sel >= 5');
  // single click and double click
  const g1 = army.find(u => u.role === 1);
  await p.mouse.click(g1.sx, g1.sy); await hud(p, "h.sel === '1'");
  // a slow software renderer can stretch the gap past the double-click window, so retry
  for (let i = 0; i < 5 && (await data(p)).sel === '1'; i++) { await p.mouse.dblclick(g1.sx, g1.sy); await p.waitForTimeout(400); }
  await hud(p, '+h.sel >= 2');
  await p.keyboard.press('Digit1');
  // take the treasure
  const chest = i0.loot.filter(l => l.cache).sort((a, b) => Math.hypot(a.x - i0.home.x, a.z - i0.home.z) - Math.hypot(b.x - i0.home.x, b.z - i0.home.z))[0];
  await look(p, chest.x, chest.z); await frames(p);
  let s = await at(p, chest.x, chest.z);
  await p.mouse.click(s.x, s.y, { button: 'right' });
  await hud(p, '+h.cmds >= 1');
  // build with the mouse
  await look(p, i0.home.x, i0.home.z); await frames(p);
  await p.click('#b-2'); await hud(p, "h.mode === 'build'"); await frames(p); await p.waitForTimeout(200);
  const site = (await info(p)).site; assert.equal(site.err, '');
  s = await at(p, site.x, site.z);
  await p.mouse.move(s.x, s.y); await frames(p); await p.mouse.click(s.x, s.y);
  await hud(p, "h.blds === '2' && h.mode === ''");
  // camera
  const c0 = await p.evaluate(() => crownProbe.cam());
  await p.keyboard.down('KeyD'); await p.waitForTimeout(400); await p.keyboard.up('KeyD');
  await p.mouse.move(640, 380); await p.mouse.wheel(0, 300); await p.waitForTimeout(300);
  const c1 = await p.evaluate(() => crownProbe.cam());
  assert.ok(c1.x > c0.x + 1 && c1.tdist > c0.tdist);
  await p.click('#s-speed'); await p.click('#s-speed');
  await wait(p, () => crownProbe.blds().some(b => b.type === 2 && b.built >= 1));
  await p.click('#t-1'); await p.keyboard.press('KeyY'); await hud(p, '+h.queued >= 4');
  await p.click('#t-2', { button: 'right' }); await hud(p, "h.queued === '2'");
  await hud(p, "h.step !== 'cache' && h.step !== 'select'");
  // a power, aimed by dragging
  await wait(p, () => +document.getElementById('hud').dataset.aether >= 50);
  await look(p, i0.home.x + 6, i0.home.z - 6); await frames(p);
  await p.keyboard.press('KeyZ'); await hud(p, "h.mode === 'power'");
  await p.mouse.move(560, 380); await p.mouse.down(); await p.mouse.move(720, 330, { steps: 5 }); await p.mouse.up();
  await wait(p, () => crownProbe.info().roads === 1);
  // minimap jump
  const mm = await p.locator('#minimap').boundingBox();
  await p.mouse.click(mm.x + mm.width / 2, mm.y + mm.height / 2); await frames(p);
  const c2 = await p.evaluate(() => crownProbe.cam()); assert.ok(Math.abs(c2.x - 48) < 3);
  await shot(p, 'desktop');
  // pause freezes time
  await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await screen(p, 'pause');
  const t0 = (await info(p)).t; await p.waitForTimeout(500); assert.equal((await info(p)).t, t0);
  await shot(p, 'pause');
  await p.click('#resume'); await screen(p, 'play');
  await p.click('#s-menu'); await p.click('#p-quit'); await p.click('#p-quit'); await screen(p, 'title');
  await p.reload(); await screen(p, 'title');
  assert.equal(await p.getAttribute('#fac-2', 'aria-checked'), 'true');
  await p.context().close();

  // doctrine draft, research and the steward
  const r = await open({ q: '?q=min&quick=1&speed=1' });
  await screen(r, 'title'); await r.click('#play'); await screen(r, 'play');
  await r.click('#offer-t'); assert.ok(await r.isHidden('#doc-0')); await r.click('#offer-t');
  await shot(r, 'offer');
  await r.click('#doc-1'); await hud(r, "h.docs === '1'");
  await r.click('#b-2'); await r.click('#m-ok');
  await wait(r, () => document.getElementById('hud').dataset.ready === '1');
  await r.click('#u-0'); await hud(r, "h.up === '1'");
  await r.click('#s-steward'); await hud(r, "h.steward === '2'");
  await r.context().close();

  // a full (shortened) battle through to the results and back
  const q = await open({ q: '?q=min&quick=1&auto=1&limit=200' });
  await screen(q, 'title'); await q.click('#play'); await screen(q, 'play');
  await wait(q, () => document.body.dataset.screen === 'results', null, 120000);
  assert.ok(await q.locator('.stats tbody tr').count() >= 6);
  await shot(q, 'results');
  await q.click('#r-again'); await screen(q, 'play'); await hud(q, '+h.t < 30');
  await q.context().close();
  console.log('desktop ok');
}

async function touch() {
  const p = await open({ mobile: true, offline: true });
  const cdp = await p.context().newCDPSession(p);
  const T = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type: 'touch' + type, touchPoints: pts.map((q, id) => ({ x: q.x, y: q.y, id })) });
  const swipe = async (a, b, hold = 0) => { await T('Start', a); if (hold) await p.waitForTimeout(hold); for (let i = 1; i <= 8; i++) await T('Move', { x: a.x + (b.x - a.x) * i / 8, y: a.y + (b.y - a.y) * i / 8 }); await p.waitForTimeout(120); await T('End'); };
  const tap = async (x, y) => { await T('Start', { x, y }); await p.waitForTimeout(40); await T('End'); await p.waitForTimeout(80); };
  await screen(p, 'title');
  // offline: live play explains itself and offers the AI
  await p.tap('#m-quick'); await screen(p, 'lobby'); await p.waitForSelector('#l-alt:not([hidden])'); await p.tap('#l-cancel'); await screen(p, 'title');
  // text entry
  await p.tap('#m-private'); await p.tap('#pv-code'); await p.keyboard.type('abc'); assert.equal(await p.inputValue('#pv-code'), 'abc');
  await p.tap('#pv-join'); assert.match(await p.textContent('#pv-err'), /eight/); await p.tap('#panel-close');
  // native scrolling in a panel
  await p.tap('#m-settings');
  const box = await p.locator('#panel-body').boundingBox();
  await T('Start', { x: box.x + 20, y: box.y + box.height - 30 });
  for (let i = 1; i <= 10; i++) { await T('Move', { x: box.x + 20, y: box.y + box.height - 30 - i * 35 }); await p.waitForTimeout(16); }
  await T('End');
  await wait(p, () => document.getElementById('panel-body').scrollTop > 0);
  await p.tap('#panel-close');

  await p.tap('#play'); await screen(p, 'play');
  let army = (await units(p)).filter(u => u.role);
  const cx = army.reduce((a, u) => a + u.x, 0) / army.length, cz = army.reduce((a, u) => a + u.z, 0) / army.length;
  await tap(200, 420); await look(p, cx, cz); await frames(p);
  if (+(await data(p)).sel) { await p.keyboard.press('Escape'); }
  army = (await units(p)).filter(u => u.role);
  // one-finger pan
  const c0 = await p.evaluate(() => crownProbe.cam());
  await swipe({ x: 200, y: 450 }, { x: 260, y: 400 }); await frames(p);
  const c1 = await p.evaluate(() => crownProbe.cam()); assert.ok(Math.hypot(c1.x - c0.x, c1.z - c0.z) > 1, 'pan');
  // pinch
  await T('Start', { x: 150, y: 420 }, { x: 240, y: 420 });
  for (let i = 1; i <= 8; i++) await T('Move', { x: 150 - i * 8, y: 420 }, { x: 240 + i * 8, y: 420 });
  await T('End'); await frames(p);
  const c2 = await p.evaluate(() => crownProbe.cam()); assert.ok(c2.tdist < c1.tdist * 0.8, 'pinch');
  assert.equal(await p.evaluate(() => visualViewport.scale), 1);
  await look(p, cx, cz); await frames(p);
  army = (await units(p)).filter(u => u.role);
  // tap to select, tap ground to move
  const u = army.find(u => u.role === 2) || army[0];
  await tap(u.sx, u.sy); await hud(p, "h.sel === '1'");
  await tap(u.sx < 195 ? u.sx + 90 : u.sx - 90, 330); await hud(p, '+h.cmds >= 1');
  await p.tap('[data-act=clear]'); await hud(p, "h.sel === '0'");
  // hold and drag selects a group
  await p.waitForTimeout(1500);
  army = (await units(p)).filter(u => u.role === 1);
  await look(p, army[0].x, army[0].z); await frames(p);
  await swipe({ x: 110, y: 340 }, { x: 290, y: 500 }, 500);
  await hud(p, '+h.sel >= 2');
  // cancelled touch does nothing
  const n = (await data(p)).cmds;
  await T('Start', { x: 200, y: 400 }); await T('Cancel'); await p.waitForTimeout(200);
  assert.equal((await data(p)).cmds, n);
  // build by touch
  await p.tap('#tab-build'); await p.tap('#b-2'); await hud(p, "h.mode === 'build'");
  await shot(p, 'touch-build');
  await p.tap('#m-ok'); await hud(p, "h.blds === '2'");
  await p.tap('#c-army'); await hud(p, '+h.sel >= 6');
  await shot(p, 'touch');
  for (const vp of [{ width: 390, height: 844 }, { width: 844, height: 390 }, { width: 360, height: 640 }]) {
    await p.setViewportSize(vp); await p.waitForTimeout(400);
    for (const id of ['s-menu', 's-steward', 'c-army', 'c-attack', 'p-0', 'p-3', 'b-2', 'b-4', 'tab-train', 'minimap', 'res']) {
      const r = await p.locator('#' + id).boundingBox();
      assert.ok(r && r.x >= -1 && r.y >= -1 && r.x + r.width <= vp.width + 1 && r.y + r.height <= vp.height + 1, `${id} inside ${vp.width}x${vp.height}: ${JSON.stringify(r)}`);
    }
    await shot(p, `touch-${vp.width}`);
  }
  // a selected building keeps clear of the powers in landscape
  await p.setViewportSize({ width: 844, height: 390 }); await p.tap('#c-home'); await p.waitForSelector('#a-worker');
  const [sel, pw] = [await p.locator('#sel').boundingBox(), await p.locator('#powers').boundingBox()];
  assert.ok(sel.x + sel.width <= pw.x + 1, 'selection panel overlaps powers');
  await p.context().close();
  console.log('touch ok');
}

async function online() {
  const a = await open(), b = await open({ mobile: true });
  for (const p of [a, b]) { await screen(p, 'title'); await p.waitForSelector('#labs-open'); }
  await a.click('#fac-1'); await b.tap('#fac-2');
  await a.click('#m-quick'); await screen(a, 'lobby');
  await b.tap('#m-quick');
  await Promise.all([screen(a, 'play'), screen(b, 'play')]);
  const ia = await info(a), ib = await info(b);
  assert.notEqual(ia.me, ib.me);
  assert.equal((await units(a, false)).length, 0, 'fog hides the rival');
  assert.match(await a.textContent('#net'), /Admiral/);
  // both march to the middle
  await a.keyboard.press('KeyQ'); await look(a, 48, 52); await frames(a);
  let s = await at(a, 47, 51); await a.mouse.click(s.x, s.y, { button: 'right' });
  await b.tap('#c-army'); await look(b, 48, 46); await frames(b);
  s = await at(b, 49, 47); await b.touchscreen.tap(s.x, s.y);
  // building through the referee
  await a.click('#b-5'); await hud(a, "h.mode === 'build'"); await a.keyboard.press('Enter'); await hud(a, "h.blds === '2'");
  await wait(a, () => crownProbe.units(false).length > 0, null, 60000);
  await wait(b, () => crownProbe.units(false).length > 0, null, 20000);
  await a.waitForTimeout(1500); await shot(a, 'online-a'); await shot(b, 'online-b');
  await b.tap('#s-menu'); await b.tap('#p-quit'); await b.tap('#p-quit');
  await screen(a, 'results'); await screen(b, 'results');
  assert.equal(await a.textContent('#results h1'), 'Victory'); assert.equal(await b.textContent('#results h1'), 'Defeat');
  await a.click('#r-menu'); await b.tap('#r-menu'); await screen(a, 'title'); await screen(b, 'title');
  assert.match(await a.textContent('#record'), /1 victory/);
  // private duel by code; leaving forfeits
  await a.click('#m-private'); await a.click('#pv-create');
  await wait(a, () => document.getElementById('l-code').textContent.length === 8);
  const code = await a.textContent('#l-code'); await shot(a, 'lobby');
  await b.tap('#m-private'); await b.fill('#pv-code', code.toLowerCase()); await b.tap('#pv-join');
  await Promise.all([screen(a, 'play'), screen(b, 'play')]);
  await b.context().close();
  await wait(a, () => /disconnected/.test(document.getElementById('net').textContent));
  await a.context().close();
  console.log('online ok');
}

async function capture() {
  const grab = async () => {
    const p = await open({ q: '?trailer=1&q=low' });
    await wait(p, () => !!window.__TRAILER__);
    const r = await p.evaluate(() => {
      const T = window.__TRAILER__; T.reset({ seed: 3, empty: true, factions: [0, 2] });
      const a = T.spawn(0, [1, 1, 2, 3, 3, 5], 40, 54, { face: -0.7 }), b = T.spawn(1, [1, 2, 2, 3, 4], 54, 44, { face: 2.4 });
      T.order(a, 54, 44); T.order(b, 40, 54); T.cast(0, 1, 42, 52, 56, 42); T.camera({ x: 48, z: 48, dist: 30 });
      T.skip(2); for (let i = 0; i < 5; i++) T.step();
      const out = { ev: T.events().length, pos: T.sim.units.map(u => u.x.toFixed(3)).join(), px: document.getElementById('scene').toDataURL().length };
      const hq = T.sim.hq(1); T.sim.damage(hq, 1e6, null, 0); T.skip(0.3);
      out.fell = T.sim.reason === 'citadel' && !T.scene.ents.has(hq.id) && T.scene.corpses.some(c => c.id === hq.id) && T.scene.ents.has(T.sim.hq(0).id);
      return out;
    });
    await p.context().close(); return r;
  };
  const [x, y] = [await grab(), await grab()];
  assert.ok(x.ev > 0); assert.ok(x.fell, 'razed Citadel collapses'); assert.equal(x.pos, y.pos); assert.equal(x.ev, y.ev);
  console.log('capture ok');
}

try {
  for (const [n, f] of Object.entries({ desktop, touch, online, capture })) if (!only || only === n) await f();
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
