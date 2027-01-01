// Real input against serve-realtime: keyboard, menus, persistence, offline play,
// multi-touch, two live profiles and the capture hook.
// CHROME=... NODE_PATH=.../node_modules node tests/india-traffic/browser.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright-core');
const base = process.env.HORN_URL ?? 'http://localhost:8766/games/india-traffic/';
const only = process.env.HORN_ONLY;
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
const errors = [];
const log = (m) => console.log('✓', m);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function open({ mobile, offline, query = '', save } = {}) {
  const ctx = await browser.newContext(mobile ? { viewport: mobile, hasTouch: true, isMobile: true, deviceScaleFactor: 1 } : { viewport: { width: 960, height: 600 } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(30000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (/Shader Error|INVALID_OPERATION|CONTEXT_LOST/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  if (save) await page.addInitScript((s) => { if (!sessionStorage.seeded) { sessionStorage.seeded = 1; localStorage.setItem('india-traffic.save', JSON.stringify(s)); } }, save);
  if (offline) { await page.route('**/sdk/labs.js', (r) => r.abort()); await page.route('**/realtime/**', (r) => r.abort()); }
  await page.goto(base + query);
  await page.waitForSelector('body[data-ready="1"]', { state: 'attached', timeout: 60000 });
  return page;
}
const data = (p) => p.evaluate(() => ({ ...document.body.dataset }));
const until = (p, fn, arg, timeout = 20000) => p.waitForFunction(fn, arg, { timeout, polling: 100 }).catch(async (e) => { console.error('waiting for', arg ?? String(fn), await data(p).catch(() => null)); throw e; });
const is = (p, k, v, t) => until(p, ([k, v]) => document.body.dataset[k] === String(v), [k, v], t);
const atLeast = (p, k, v, t) => until(p, ([k, v]) => Number(document.body.dataset[k]) >= v, [k, v], t);
const done = (p) => p.context().close();
// Put the player somewhere specific without a long drive.
const warp = (p, x, z, a = 0) => p.evaluate(([x, z, a]) => { const g = window.hornOK.game; g.traffic.target = 0; g.cows = []; g.teleport(x, z, a); }, [x, z, a]);

async function desktop() {
  const p = await open({ offline: true, save: { cash: 2000 } });
  assert.equal((await data(p)).screen, 'title');
  await p.click('#tHelp');
  assert.match(await p.textContent('#panelBody'), /Playing together/);
  await p.keyboard.press('Escape');
  await is(p, 'screen', 'title');
  await p.click('#play');
  await is(p, 'mode', 'drive');
  await is(p, 'net', 'offline');
  assert.match(await p.textContent('#netText'), /Offline/);
  log('starts offline when the hub is unreachable');

  await p.keyboard.down('KeyW');
  await is(p, 'ctx', 'Start');
  await p.keyboard.up('KeyW');
  await p.keyboard.press('KeyE');
  await is(p, 'job', 'tiffin');
  await until(p, () => document.getElementById('sub').textContent.includes('Usha Aunty'));
  await p.keyboard.press('KeyH'); await atLeast(p, 'honks', 1);
  await p.keyboard.press('KeyR'); await is(p, 'station', 1);
  await until(p, () => window.hornOK.sound.ctx?.state === 'running' && !!window.hornOK.sound.cur, null, 30000);
  log('drive, take a job, honk and hear the radio');

  await p.keyboard.press('Escape');
  await is(p, 'screen', 'paused');
  await p.click('text=Abandon job');
  await is(p, 'job', '');
  await warp(p, -333, 150, Math.PI);
  await p.keyboard.press('KeyF'); await is(p, 'mode', 'foot');
  const z0 = Number((await data(p)).z);
  await p.keyboard.down('KeyW'); await sleep(600); await p.keyboard.up('KeyW');
  await until(p, (z) => Math.abs(Number(document.body.dataset.z) - z) > 1, z0);
  await p.keyboard.press('Space');
  await until(p, () => window.hornOK.game.stats.jumps === 1);
  await p.keyboard.press('KeyJ');
  await until(p, () => window.hornOK.game.player.swingT < 1);
  await p.evaluate(() => { const g = window.hornOK.game; g.player.x = g.lastCar.x + 1.6; g.player.z = g.lastCar.z; });
  await p.click('#prompt');
  await is(p, 'mode', 'drive');
  log('get out, run, jump, swing and get back in');

  await p.keyboard.press('KeyM'); await is(p, 'tab', 'map');
  await p.click('#bigmap');
  assert.ok(await p.evaluate(() => !!window.hornOK.game.waypoint));
  await p.click('[data-tab=garage]');
  await p.click('#panelBody .card .btn.go >> nth=0');
  await is(p, 'perks', 1);
  await p.click('[data-tab=settings]');
  await p.click('#set-assist');
  await p.click('[data-tab=jobs]');
  await p.click('#quit'); await is(p, 'screen', 'title');
  await p.reload(); await p.waitForSelector('body[data-ready="1"]', { state: 'attached', timeout: 60000 });
  await p.keyboard.press('Enter'); await is(p, 'perks', 1);
  assert.equal((await data(p)).station, '1');
  log('map waypoint, upgrade and settings survive a reload');
  await done(p);
}

async function touch(viewport) {
  const p = await open({ mobile: viewport });
  const cdp = await p.context().newCDPSession(p);
  const send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
  const mid = async (sel) => { const b = await p.locator(sel).boundingBox(); assert.ok(b, sel); const [w, h] = await p.$eval(sel, (e) => [e.offsetWidth, e.offsetHeight]); assert.ok(w >= 44 && h >= 44, `${sel} ${w}×${h}`); return [b.x + b.width / 2, b.y + b.height / 2]; };
  const tap = async (sel) => { const [x, y] = await mid(sel); await p.touchscreen.tap(x, y); };

  await tap('#tHelp'); await is(p, 'screen', 'menu');
  const box = await p.locator('#panelBody').boundingBox();
  const cx = box.x + box.width / 2, y0 = box.y + box.height - 30;
  await send('touchStart', [[cx, y0]]);
  for (let i = 1; i <= 10; i++) { await send('touchMove', [[cx, y0 - i * 20]]); await sleep(16); }
  await sleep(200); await send('touchEnd', []); await sleep(300); // no fling left to swallow the next tap
  await until(p, () => document.getElementById('panelBody').scrollTop > 40);
  await tap('#close'); await is(p, 'screen', 'title');
  await tap('#tOnline');
  assert.equal(await p.getAttribute('#tOnline', 'aria-pressed'), 'false');
  await tap('#play'); await is(p, 'mode', 'drive');
  await warp(p, -333, 250, Math.PI);
  await sleep(300);

  // steer with one thumb while the other holds boost and taps the horn
  const [sx, sy] = await mid('#stick'), [bx, by] = await mid('#tBoost'), [hx, hy] = await mid('#tHorn');
  await send('touchStart', [[sx, sy, 0]]);
  for (let i = 1; i <= 5; i++) await send('touchMove', [[sx, sy - i * 10, 0]]);
  await atLeast(p, 'speed', 15);
  await send('touchStart', [[sx, sy - 50, 0], [bx, by, 1]]);
  await until(p, () => window.hornOK.game.player.car.boost);
  await send('touchStart', [[sx, sy - 50, 0], [bx, by, 1], [hx, hy, 2]]);
  await atLeast(p, 'honks', 1);
  await send('touchEnd', [[bx, by, 1], [hx, hy, 2]]);
  await until(p, () => !window.hornOK.game.player.car.boost);
  assert.ok(await p.evaluate(() => window.hornOK.game.inp.gas > 0), 'the stick survives the other thumb lifting');
  await send('touchCancel', []);
  await until(p, () => window.hornOK.game.inp.gas === 0);

  // look around by dragging the open side of the screen
  const lx = viewport.width * 0.62, ly = viewport.height * (viewport.height > viewport.width ? 0.6 : 0.45);
  await send('touchStart', [[lx, ly, 0]]);
  for (let i = 1; i <= 5; i++) await send('touchMove', [[lx + i * 12, ly, 0]]);
  await send('touchEnd', []);
  await until(p, () => Math.abs(window.hornOK.view.orbit) > 0.1);

  await warp(p, -333, 250, Math.PI);
  await tap('#tEnter'); await is(p, 'mode', 'foot');
  await sleep(300);
  await tap('#tAttack');
  await until(p, () => window.hornOK.game.player.swingT < 2);
  await tap('#tRoll');
  await until(p, () => window.hornOK.game.player.rollCd > -0.5 && window.hornOK.game.player.rollCd !== 0);
  await sleep(600);
  await p.evaluate(() => { const g = window.hornOK.game; g.player.x = g.lastCar.x + 1.6; g.player.z = g.lastCar.z; });
  await p.waitForSelector('#tEnter:visible');
  await tap('#tEnter'); await is(p, 'mode', 'drive');
  await tap('#btnPause'); await is(p, 'screen', 'paused');
  await tap('[data-tab=map]'); await is(p, 'tab', 'map');
  await tap('#close'); await is(p, 'screen', 'play');
  assert.equal(await p.evaluate(() => visualViewport.scale), 1);
  log(`touch at ${viewport.width}×${viewport.height}: scrolling, two thumbs, cancel, look, buttons`);
  await done(p);
}

async function together() {
  const a = await open({ query: '?play=1' });
  await is(a, 'net', 'live');
  assert.equal((await data(a)).shared, '0');
  const b = await open({ query: '?play=1' });
  for (const p of [a, b]) { await is(p, 'peers', 1); await is(p, 'shared', 1); }
  await until(b, () => document.querySelectorAll('#tags .tagp').length === 1);
  log('two profiles meet in one city');

  await a.keyboard.press('KeyT'); await a.keyboard.press('Digit2');
  await until(b, () => document.getElementById('feed').textContent.includes('Side please!'));
  await a.keyboard.press('KeyH');
  await until(b, () => [...window.hornOK.game.peers.values()][0].hornT !== undefined);

  // the menu doesn't drop the seat while there's company
  await a.keyboard.press('Escape'); await is(a, 'screen', 'paused');
  assert.match(await a.textContent('#panelBody'), /Drivers in town/);
  await sleep(500);
  assert.equal((await data(b)).peers, '1');
  await a.keyboard.press('Escape'); await is(a, 'screen', 'play');

  await warp(a, -333, 200, Math.PI);
  await until(b, () => [...window.hornOK.game.peers.values()][0].x < -300);
  await warp(b, -329, 200, Math.PI);
  await b.keyboard.press('KeyF'); await is(b, 'mode', 'foot');
  await b.evaluate(() => { const g = window.hornOK.game; g.lastCar.dead = true; g.traffic.cars = g.traffic.cars.filter((c) => !c.dead); });
  await b.keyboard.press('KeyF'); await is(b, 'mode', 'riding');
  await a.keyboard.down('KeyW'); await sleep(1200); await a.keyboard.up('KeyW');
  await until(b, () => Number(document.body.dataset.z) < 197);
  await b.keyboard.press('KeyF'); await is(b, 'mode', 'foot');
  log('shouts, horns and ride-alongs cross the wire');

  await a.evaluate(() => window.hornOK.game.police.set(1, 'test'));
  await is(b, 'ctx', 'Decoy');
  await b.keyboard.press('KeyE');
  await is(a, 'stars', 0); await is(b, 'stars', 1);
  await b.evaluate(() => window.hornOK.game.police.clear());

  // take part in whatever event the hub picked
  await is(a, 'event', 1, 30000);
  await a.evaluate(async () => {
    const R = await import('./js/rules.js'), g = window.hornOK.game, S = g.street, w = S.w;
    if (w.kind === R.KIND.MANGO) { const m = R.mangoAt(w, 0); g.teleport(m.x, m.z); }
    else if (w.kind === R.KIND.RACE) { const q = R.gateAt(w, 0); g.teleport(q.x, q.z); }
    else { const q = R.chaseAt(w, S.now); g.teleport(q.x + 6, q.z); await new Promise((r) => setTimeout(r, 300)); S.hitTarget(3); }
  });
  await until(b, () => window.hornOK.game.street.w.board.length === 1);
  await until(b, () => document.querySelectorAll('#evBoard li').length === 1);
  log('decoys and shared event scores sync');

  await done(b);
  await is(a, 'peers', 0);
  await a.keyboard.press('Escape'); await is(a, 'net', 'off');
  await a.keyboard.press('Escape'); await is(a, 'net', 'live');
  log('leaving, pausing alone and rejoining');
  await done(a);
}

async function capture() {
  const p = await open({ query: '?trailer=1&q=low' });
  const run = () => p.evaluate(() => {
    const D = window.__TRAILER__;
    D.reset({ seed: 3, at: [-333, 200, Math.PI], car: 'bike', speed: 15, goal: { x: -333, z: -200 } });
    D.traffic('bus', -330, 150, Math.PI, 6, { speed: 8 });
    D.warm(0.5); D.press('horn');
    for (let i = 0; i < 3; i++) D.step(1 / 60, 0.5);
    return { z: D.game.player.z, honk: D.events().some((e) => e.type === 'honk' && e.self) };
  });
  const one = await run();
  assert.ok(one.honk);
  assert.deepEqual(await run(), one);
  log('capture hook is deterministic');
  await done(p);
}

try {
  const all = { desktop, landscape: () => touch({ width: 844, height: 390 }), portrait: () => touch({ width: 390, height: 844 }), together, capture };
  for (const [k, f] of Object.entries(all)) if (!only || only.split(',').includes(k)) await f();
  assert.deepEqual(errors, []);
  console.log('all browser checks passed');
} finally { await browser.close(); }
