// Real-browser checks against a local serve-realtime: a full shift by keyboard
// and mouse at the real pace, saved progress, genuine multi-touch, two
// independent profiles in one pit, and the capture hook.
// CHROME=/path/to/chrome NODE_PATH=/path/with/playwright-core node tests/coal-mine/browser.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright-core');
const base = process.env.COAL_URL || 'http://localhost:8766/games/coal-mine/';
const only = process.env.ONLY;
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];

async function open({ size = [960, 600], touch = false, offline = false, q = 'debug=1&q=minimal', prefs = {} } = {}) {
  const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, hasTouch: touch, isMobile: touch });
  await ctx.addInitScript((prefs) => {
    if (!localStorage.getItem('coal-mine.prefs-v1')) localStorage.setItem('coal-mine.prefs-v1', JSON.stringify({ mouseLock: false, mates: false, ...prefs }));
  }, prefs);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (/Shader Error|GL_INVALID|CONTEXT_LOST/.test(m.text())) errors.push(m.text()); });
  if (offline) await page.route('**/sdk/labs.js', (r) => r.abort());
  await page.goto(`${base}?${q}`);
  if (!q.includes('trailer')) await page.waitForSelector('#play:enabled', { timeout: 90000 });
  return page;
}
const hud = (p) => p.evaluate(() => ({ ...document.getElementById('hud').dataset }));
const until = (p, fn, arg, timeout = 40000) => p.waitForFunction(fn, arg, { timeout, polling: 50 });
const is = (p, k, v, timeout) => until(p, ([k, v]) => document.getElementById('hud').dataset[k] === String(v), [k, v], timeout);
const reach = (p, k, n = 1) => until(p, ([k, n]) => +document.getElementById('hud').dataset[k] >= n, [k, n]);
const screen = (p, s) => until(p, (s) => document.body.dataset.screen === s, s);
const ev = (p, fn, arg) => p.evaluate(fn, arg);

// Shortcuts past the long walks. Every job itself is done with real input.
const put = (p, x, z, yaw = 0) => ev(p, ([x, z, yaw]) => {
  const { game: g, view, M } = window.coalDebug;
  Object.assign(g.p, { x, z, y: M.floorAt(x, z), yaw, vx: 0, vz: 0 });
  view.yaw = yaw; view.snap = true;
}, [x, z, yaw]);
const station = (p, name) => ev(p, (name) => {
  const { game: g, view, M } = window.coalDebug, s = M.STATIONS[name];
  const yaw = Math.atan2(-(s.x - s.use[0]), -(s.z - s.use[1]));
  Object.assign(g.p, { x: s.use[0], z: s.use[1], y: 0, yaw, vx: 0, vz: 0 });
  view.yaw = yaw; view.snap = true;
}, name);
const atFace = (p, i = 0, u = 0) => ev(p, ([i, u]) => {
  const { game: g, view, M, F } = window.coalDebug, f = M.FACES[i], yaw = Math.atan2(f.nx, f.nz);
  F.lodging = false;
  Object.assign(g.p, { x: f.x + f.nx * 1.3 + f.rx * u, z: f.z + f.nz * 1.3 + f.rz * u, y: f.y, yaw, vx: 0, vz: 0 });
  view.yaw = yaw; view.snap = true;
}, [i, u]);
const give = (p, codes) => ev(p, (codes) => { const g = window.coalDebug.game; g.loose.push(...codes); g.autoStow(); }, codes);
const soften = (p, left = 8) => ev(p, (left) => { const g = window.coalDebug.game; g.world.slots[g.hew.slot][1] = left; }, left);
// Screen position of a cell of the held lump, and its orientation.
const held = (p) => ev(p, () => {
  const ui = window.coalDebug.packui, h = ui.held, r = ui.cv.getBoundingClientRect();
  if (!h) return null;
  for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) if (ui.overHeld(h.fx + i + 0.5, h.fy + j + 0.5))
    return { o: h.o, x: r.x + ui.m + (h.fx + i + 0.5) * ui.cell, y: r.y + ui.m + (h.fy + j + 0.5) * ui.cell, cell: ui.cell, fx: h.fx, fy: h.fy };
});
async function hold(p, key, fn, arg) { await p.keyboard.down(key); try { await until(p, fn, arg); } finally { await p.keyboard.up(key); } }
const charged = () => { const h = window.coalDebug.game.hew; return !h || h.phase !== 'lift' || h.charge >= 0.72; };
const swing = (p) => hold(p, 'Space', charged);
const modeIs = (m) => window.coalDebug.game.mode === m;

async function desktop() {
  const p = await open({ offline: true, prefs: { mates: true } });
  await p.click('#open-help'); await p.waitForSelector('#menu .help'); await p.click('#resume');
  await p.click('#play'); await screen(p, 'play');
  await reach(p, 'mates', 3);
  assert.equal((await hud(p)).live, '0');
  await ev(p, () => { window.coalDebug.settings.mates = false; });

  // walk and look
  const z0 = +(await hud(p)).z;
  await hold(p, 'KeyW', (z) => window.coalDebug.game.p.z < z - 1.5, z0);
  await p.mouse.move(480, 300); await p.mouse.down(); await p.mouse.move(560, 300, { steps: 4 }); await p.mouse.up();
  await until(p, () => Math.abs(window.coalDebug.view.yaw) > 0.2);

  // hew, lever and heave at the real pace
  await atFace(p); await is(p, 'focus', 'face');
  await p.keyboard.press('Space'); await is(p, 'mode', 'hew');
  await swing(p); await reach(p, 'swings');
  assert.match(await p.textContent('#hew-call'), /Clean|True|Fair|Held/);
  await is(p, 'phase', 'ready');
  await soften(p); await swing(p); await is(p, 'phase', 'hang');
  await hold(p, 'Space', () => window.coalDebug.hud.breaks > 0);
  await is(p, 'focus', 'lump');
  await hold(p, 'Space', modeIs, 'pack');

  // pack: turn, flip, drag, undo, keyboard
  assert.equal((await held(p)).o, 0);
  await p.click('#pk-rotr'); assert.equal((await held(p)).o, 1);
  await p.keyboard.press('KeyF'); assert.ok((await held(p)).o >= 4);
  await p.click('#pk-fit');
  let h = await held(p);
  await p.mouse.move(h.x, h.y); await p.mouse.down(); await p.mouse.move(h.x, h.y - h.cell, { steps: 5 }); await p.mouse.up();
  await reach(p, 'items');
  await p.click('#pk-undo'); await is(p, 'items', 0);
  await p.keyboard.press('KeyG'); await p.keyboard.press('Enter'); await reach(p, 'items');
  assert.match(await p.textContent('#pk-mark'), /^[ABCD]$/);
  await p.click('#pk-done'); await is(p, 'mode', 'walk');

  // a heavier load tips; bracing answers
  await give(p, [20]);
  await put(p, 0.4, -8, Math.PI);
  await ev(p, () => { const q = window.coalDebug.game.p; q.mercy = 0; q.lean = 0.7; });
  await p.waitForSelector('#balance:not([hidden])');
  await hold(p, 'KeyQ', () => window.coalDebug.game.p.lean < 0.3);
  await p.keyboard.press('KeyC'); await until(p, () => !!window.coalDebug.game.dropped);
  await p.keyboard.press('KeyC'); await until(p, () => !window.coalDebug.game.dropped);

  // weigh in, shop, read the notices
  await station(p, 'scale'); await is(p, 'focus', 'scale');
  await hold(p, 'Space', () => window.coalDebug.game.stats.loads > 0);
  await p.waitForSelector('#docket:not([hidden])');
  await reach(p, 'scrip'); await reach(p, 'crewkg');
  await station(p, 'store'); await is(p, 'focus', 'store');
  await p.keyboard.press('KeyF'); await p.waitForSelector('#sheet[data-kind=shop]');
  await p.click('#buy-frame'); assert.match(await p.textContent('.sheet-foot'), /short/);
  await ev(p, () => window.coalDebug.game.earn(100));
  await p.click('#buy-lamp');
  await until(p, () => window.coalDebug.game.save.lamp === 1);
  await p.click('#sheet-close'); await is(p, 'mode', 'walk');
  await station(p, 'board'); await is(p, 'focus', 'board');
  await p.keyboard.press('Space'); await p.waitForSelector('#sheet[data-kind=board] .ranks');
  await p.keyboard.press('Escape'); await is(p, 'mode', 'walk');

  // settings and rebinding
  await p.keyboard.press('Escape'); await screen(p, 'paused');
  await p.click('#tab-settings'); await p.fill('#set-shake', '0'); await p.click('#set-captions');
  await p.click('#tab-keys'); await p.click('#key-signal'); await p.keyboard.press('KeyK');
  assert.equal(await p.textContent('#key-signal'), 'K');
  await p.click('#resume'); await screen(p, 'play');
  await p.keyboard.press('KeyK'); await reach(p, 'calls');

  // clock off at the cage; the career survives a reload
  await station(p, 'cage'); await is(p, 'focus', 'cage');
  await p.keyboard.press('KeyF'); await screen(p, 'summary');
  assert.equal(await p.textContent('#sheet .stamp'), 'Clocked off');
  await p.click('#to-title'); await screen(p, 'title');
  await p.reload(); await p.waitForSelector('#play:enabled', { timeout: 90000 });
  assert.equal(await p.textContent('#play-label'), 'Back down the pit');
  assert.match(await p.textContent('#career'), /kg carried/);
  await p.click('#open-settings');
  assert.equal(await p.inputValue('#set-shake'), '0');
  assert.equal(await p.getAttribute('#set-captions', 'aria-pressed'), 'true');
  await p.context().close();
  console.log('ok desktop: offline shift, hewing, packing, bracing, pay, store, settings, persistence');
}

async function fingers(p) {
  const cdp = await p.context().newCDPSession(p), pts = new Map();
  const send = (type, list = [...pts.values()]) => cdp.send('Input.dispatchTouchEvent', { type: 'touch' + type, touchPoints: list });
  const t = {
    async at(sel) {
      const r = await p.locator(sel).boundingBox();
      assert.ok(r, sel);
      assert.ok(r.width >= 40 && r.height >= 40, `${sel} is ${r.width}x${r.height}`);
      const v = p.viewportSize();
      assert.ok(r.x >= -1 && r.y >= -1 && r.x + r.width <= v.width + 1 && r.y + r.height <= v.height + 1, `${sel} off screen`);
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    },
    down(id, x, y) { pts.set(id, { id, x, y }); return send('Start'); },
    async move(id, x, y, n = 4) {
      const a = pts.get(id);
      for (let i = 1; i <= n; i++) { pts.set(id, { id, x: a.x + ((x - a.x) * i) / n, y: a.y + ((y - a.y) * i) / n }); await send('Move'); }
    },
    up(id) { const a = pts.get(id); pts.delete(id); return send('End', [a]); },
    cancel() { pts.clear(); return send('Cancel'); },
    async tapAt(x, y) { await t.down(9, x, y); await p.waitForTimeout(50); await t.up(9); },
    async tap(sel) { const a = await t.at(sel); await t.tapAt(a.x, a.y); },
    async hold(sel, fn, arg) { const a = await t.at(sel); await t.down(8, a.x, a.y); try { await until(p, fn, arg); } finally { await t.up(8); } },
  };
  return t;
}

async function touch() {
  const p = await open({ size: [390, 844], touch: true, offline: true });
  const t = await fingers(p);
  // one finger scrolls the settings
  await t.tap('#open-settings'); await screen(p, 'paused');
  const box = await p.locator('#menu-body').boundingBox();
  await t.down(1, box.x + 30, box.y + box.height - 60); await t.move(1, box.x + 30, box.y + 80, 10); await t.up(1);
  await until(p, () => document.getElementById('menu-body').scrollTop > 0);
  await p.waitForTimeout(1200); // a tap during the fling only stops it
  await t.tap('#resume'); await screen(p, 'title');
  await t.tap('#play'); await screen(p, 'play');
  for (const s of ['#t-work', '#t-pack', '#t-tea', '#t-frame', '#t-signal', '#pause', '#mute']) await t.at(s);

  // walk, look and call out with three fingers at once
  const s = await t.at('#stick'), z0 = +(await hud(p)).z;
  await t.down(1, s.x, s.y); await t.move(1, s.x, s.y - 55);
  await until(p, (z) => window.coalDebug.game.p.z < z - 0.8, z0);
  await t.down(2, 250, 300); await t.move(2, 320, 300);
  await until(p, () => Math.abs(window.coalDebug.view.yaw) > 0.2);
  const c = await t.at('#t-signal');
  await t.down(3, c.x, c.y); await reach(p, 'calls'); await t.up(3);
  assert.ok(await ev(p, () => window.coalDebug.input.stick[1] > 0.5), 'stick still held');
  await t.up(2); await t.up(1);
  await until(p, () => window.coalDebug.input.ptr.size === 0 && window.coalDebug.game.p.speed < 0.05);

  // hew by touch
  await atFace(p); await is(p, 'focus', 'face');
  await t.tap('#t-work'); await is(p, 'mode', 'hew');
  const slot = await ev(p, () => window.coalDebug.game.hew.slot);
  await t.tap('#t-next'); await until(p, (s) => window.coalDebug.game.hew.slot !== s, slot);
  await soften(p);
  await t.hold('#t-work', charged); await is(p, 'phase', 'hang');
  await t.hold('#t-work', () => window.coalDebug.hud.breaks > 0);
  await is(p, 'focus', 'lump');
  await t.hold('#t-work', modeIs, 'pack');

  // pack by touch
  await t.tap('#pk-rotr'); await until(p, () => window.coalDebug.packui.held.o === 1);
  await t.tap('#pk-fit');
  let h = await held(p);
  await t.down(1, h.x, h.y); await t.move(1, h.x, h.y - h.cell * 0.6, 6); await t.up(1);
  await reach(p, 'items');
  await t.tap('#pk-undo'); await is(p, 'items', 0);
  await t.tap('#pk-fit'); h = await held(p); await t.tapAt(h.x, h.y);
  await reach(p, 'items');
  await t.tap('#pk-done'); await is(p, 'mode', 'walk');

  // walk and brace together
  await give(p, [20]);
  await put(p, 0.3, -9, Math.PI);
  await p.waitForSelector('#t-bl:not([hidden])');
  const s2 = await t.at('#stick'), bl = await t.at('#t-bl');
  await t.down(1, s2.x, s2.y); await t.move(1, s2.x, s2.y - 55);
  await t.down(2, bl.x, bl.y);
  await until(p, () => window.coalDebug.game.p.bracing === -1 && window.coalDebug.game.p.speed > 0.2);
  await t.cancel();
  await until(p, () => window.coalDebug.input.ptr.size === 0 && !document.querySelector('#touch [aria-pressed=true]'));
  assert.equal(await ev(p, () => visualViewport.scale), 1);

  // turned sideways, everything stays reachable
  await p.setViewportSize({ width: 844, height: 390 });
  await until(p, () => window.coalDebug.view.w === 844);
  for (const q of ['#t-work', '#t-pack', '#t-tea', '#t-frame', '#t-signal', '#t-bl', '#t-br', '#pause']) await t.at(q);
  await t.tap('#t-pack'); await is(p, 'mode', 'pack');
  for (const q of ['#pk-done', '#pk-rotr', '#pk-fit']) await t.at(q);
  await t.tap('#pk-done'); await is(p, 'mode', 'walk');
  await station(p, 'scale'); await is(p, 'focus', 'scale');
  await t.hold('#t-work', () => window.coalDebug.game.stats.loads > 0);
  await t.tap('#pause'); await screen(p, 'paused');
  await t.tap('#clockoff'); await screen(p, 'summary');
  await p.context().close();
  console.log('ok touch: scrolling, three-finger play, hewing, packing, bracing, cancel, landscape');
}

async function duo() {
  const prefs = { autoHold: true };
  const a = await open({ size: [720, 450], prefs }), b = await open({ size: [720, 450], prefs });
  await until(a, () => document.body.dataset.net === 'ready');
  await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")');
  await a.check('#labs-publish'); await a.click('#labs-close');
  await a.click('#play'); await until(a, () => document.body.dataset.net === 'live');
  assert.equal((await hud(a)).live, '0', 'alone in the room, the private pit carries on');
  await b.click('#play');
  for (const p of [a, b]) { await reach(p, 'live'); await reach(p, 'mates'); }
  assert.match(await a.textContent('#h-net'), /Live crew · 2/);

  // movement and a call carry across
  await hold(a, 'KeyW', () => window.coalDebug.game.p.z < 1);
  await until(b, () => window.coalDebug.game.mates[0].z < 1.5);
  await a.keyboard.press('KeyG');
  await until(b, () => [...window.coalDebug.hud.tags.values()].some((t) => t.sayT > 0));

  // cut one lump together
  const face = await ev(a, () => [0, 1, 2].find((f) => [0, 1, 2].every((i) => { const s = window.coalDebug.game.world.slots[f * 3 + i]; return s[1] > 0 && !s[4].length; })));
  assert.notEqual(face, undefined, 'needs an untouched Top Seam face');
  const slot = face * 3 + 1, lying = +(await hud(b)).drops;
  await atFace(a, face, 0); await atFace(b, face, 0.3);
  for (const p of [a, b]) { await is(p, 'focus', 'face'); await p.keyboard.press('Space'); await is(p, 'mode', 'hew'); await ev(p, (s) => window.coalDebug.game.target(s), slot); }
  const full = await ev(b, (s) => window.coalDebug.game.world.slots[s][1], slot);
  await swing(b);
  await until(a, ([s, f]) => window.coalDebug.game.world.slots[s][1] < f, [slot, full]);
  await swing(a);
  // finish the cutting through the same channel the pick uses
  while (await ev(a, (s) => window.coalDebug.game.world.slots[s][1] > 0, slot)) {
    await ev(a, (s) => { const g = window.coalDebug.game, left = g.world.slots[s][1]; if (left > 0) g.op([1, s, Math.min(60, left)]); }, slot);
    await a.waitForTimeout(400);
  }
  await reach(a, 'breaks'); await reach(b, 'scrip'); await reach(b, 'drops', lying + 1);
  await is(a, 'focus', 'lump');
  await a.keyboard.press('Space'); await is(a, 'mode', 'pack'); await is(b, 'drops', lying);
  await a.click('#pk-fit'); await a.keyboard.press('Enter'); await reach(a, 'items');
  await a.click('#pk-done'); await is(a, 'mode', 'walk');
  await ev(b, () => window.coalDebug.game.leaveFace());

  // lend a shoulder, then help up
  await give(a, [20]);
  await put(a, 0, 1.5); await put(b, 1.2, 1.5, Math.PI / 2);
  await is(b, 'focus', 'help');
  await b.keyboard.press('Space'); await reach(b, 'helping'); await reach(a, 'helped');
  await b.keyboard.press('Space'); await is(a, 'helped', 0);
  await ev(a, () => { window.coalDebug.T.fallSec = 12; window.coalDebug.game.fall(1); });
  await is(b, 'focus', 'helpup');
  await b.keyboard.press('Space');
  await until(a, () => window.coalDebug.game.mode !== 'fall' || window.coalDebug.game.modeT >= 12, null, 8000);
  await is(a, 'mode', 'walk');

  // what one weighs fills the other's wagon
  await station(a, 'scale'); await is(a, 'focus', 'scale');
  await a.keyboard.press('Space'); await reach(a, 'loads'); await reach(b, 'crewkg');

  // a short breather keeps the seat; clocking off gives it up and publishes
  await b.keyboard.press('Escape'); await screen(b, 'paused');
  await b.click('#resume'); await reach(b, 'live');
  await a.keyboard.press('Escape'); await a.click('#clockoff'); await screen(a, 'summary');
  await is(b, 'mates', 0);
  await a.click('#labs-results'); await a.waitForSelector('#labs-rows li[data-mine=true]');
  await a.click('#labs-progress');
  assert.match(await a.textContent('#labs-current'), /kg carried/);
  await a.click('#labs-devices summary'); await a.fill('#labs-code', 'abc');
  assert.equal(await a.inputValue('#labs-code'), 'abc');
  await a.context().close(); await b.context().close();
  console.log('ok multiplayer: presence, calls, shared cutting, shoulder, help up, wagon, leaderboard, saved career');
}

async function capture() {
  const take = async () => {
    const p = await open({ size: [640, 360], q: 'trailer=1&q=minimal' });
    await until(p, () => !!window.coalTrailer);
    const r = await ev(p, () => {
      const D = window.coalTrailer, seen = [];
      D.setup({ seed: 4 }); D.atFace(0); D.g.enterFace(0);
      for (let i = 0; i < 150; i++) seen.push(...D.step(1 / 60).map((e) => e.t));
      return { seen, state: D.state() };
    });
    await p.context().close();
    return r;
  };
  const one = await take();
  assert.ok(one.seen.includes('hit'));
  assert.deepEqual(await take(), one);
  console.log('ok capture: fixed steps repeat exactly');
}

try {
  for (const f of [desktop, touch, duo, capture]) if (!only || only === f.name) await f();
  assert.deepEqual(errors, []);
} catch (e) {
  for (const c of browser.contexts()) for (const p of c.pages()) {
    console.error(await p.evaluate(() => ({ ...document.body.dataset, ...document.getElementById('hud')?.dataset })).catch(() => ''));
    await p.evaluate(() => window.coalDebug?.live?.leave()).catch(() => {});
  }
  throw e;
} finally { await browser.close(); }
