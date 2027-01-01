// Real-browser checks against a local serve-realtime: keyboard play, saved
// progress, genuine multi-touch, and two independent profiles in one realm.
// CHROME=/path/to/chrome NODE_PATH=/path/with/playwright-core node tests/bloodcraft/browser.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright-core');
const base = process.env.BLOODCRAFT_URL || 'http://localhost:8766/games/bloodcraft/';
const url = base + (base.includes('?') ? '&' : '?') + 'q=low';
const only = process.env.ONLY;
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];

async function open({ mobile = false, offline = false } = {}) {
  const ctx = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 800, height: 500 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (/Shader Error|GL_INVALID|CONTEXT_LOST/.test(m.text())) errors.push(m.text()); });
  if (offline) await page.route('**/sdk/labs.js', (r) => r.abort());
  await page.goto(url);
  await page.waitForSelector('#play:enabled', { timeout: 60000 });
  return page;
}
const hud = (p) => p.evaluate(() => Object.fromEntries(Object.entries(document.getElementById('hud').dataset).map(([k, v]) => [k, +v])));
const until = (p, fn, arg, timeout = 40000) => p.waitForFunction(fn, arg, { timeout, polling: 100 });
const reach = (p, key, n = 1) => until(p, ([k, n]) => +document.getElementById('hud').dataset[k] >= n, [key, n]);

async function desktop() {
  const p = await open({ offline: true });
  await p.click('#cls1');
  assert.match(await p.textContent('#ciName'), /Hemomancer/);
  await p.click('#play');
  await until(p, () => document.body.dataset.screen === 'play');
  await reach(p, 'maxhp');
  assert.equal((await hud(p)).online, 0);
  // walk to the Provost at (6.5, 91) and accept the first quest; slow frames can carry us past her
  for (let i = 0; i < 12; i++) {
    const h = await hud(p), key = h.z > 91 ? 'KeyW' : 'KeyS';
    if (i && await p.locator('#prompt').isVisible()) break;
    await p.keyboard.down(key); await p.waitForSelector('#prompt:not([hidden])', { timeout: i ? 3000 : 30000 }).catch(() => {}); await p.keyboard.up(key);
    await p.waitForTimeout(500);
  }
  await p.waitForSelector('#prompt:not([hidden])', { timeout: 5000 });
  await p.keyboard.press('KeyE'); await p.waitForSelector('#dialog:not([hidden])');
  assert.match(await p.textContent('#dialog h3'), /First Draw/);
  await p.keyboard.press('KeyE'); await reach(p, 'accepted');
  await p.keyboard.press('Space'); await reach(p, 'jumps');
  await p.keyboard.press('ShiftLeft'); await reach(p, 'dodges');
  // fight the effigy
  await p.keyboard.press('Tab'); await until(p, () => +document.getElementById('hud').dataset.target >= 0);
  await p.keyboard.press('Digit1'); await reach(p, 'casts');
  await p.keyboard.press('Digit5'); await reach(p, 'refused');
  // panels
  await p.keyboard.press('KeyC'); await p.waitForSelector('#sheet[data-panel=char]:not([hidden])');
  await p.keyboard.press('Escape'); await p.waitForSelector('#sheet', { state: 'hidden' });
  await p.keyboard.press('KeyP'); await p.click('#muster'); await reach(p, 'party', 4);
  await p.keyboard.press('Escape');
  await p.keyboard.press('KeyR'); await reach(p, 'pacts');
  await p.click('#mapBtn'); await p.waitForSelector('#bigmap'); await p.click('#sheet .x');
  // settings persist, progress persists
  await p.click('#btnPause'); await p.click('#o-captions');
  await p.fill('#o-shake', '0'); await p.click('#resume');
  await until(p, () => document.body.dataset.screen === 'play');
  await p.reload(); await p.waitForSelector('#play:enabled', { timeout: 60000 });
  assert.equal(await p.textContent('#play'), 'Continue');
  assert.equal(await p.getAttribute('#cls1', 'aria-checked'), 'true');
  await p.click('#openSettings'); assert.equal(await p.getAttribute('#o-captions', 'aria-pressed'), 'true'); assert.equal(await p.inputValue('#o-shake'), '0');
  await p.click('#resume'); await p.click('#play'); await reach(p, 'quests');
  await p.context().close();
  console.log('ok desktop: offline start, quest, combat, party, pact, persistence');
}

async function touch() {
  const p = await open({ mobile: true, offline: true }), cdp = await p.context().newCDPSession(p);
  const fingers = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type: 'touch' + type, touchPoints });
  const mid = async (sel, id = 1) => { const r = await p.locator(sel).boundingBox(); assert.ok(r, sel); assert.ok(r.width >= 43.5 && r.height >= 43.5, `${sel} is ${r.width}x${r.height}`); return { x: r.x + r.width / 2, y: r.y + r.height / 2, id }; };
  // one-finger scrolling in settings
  await p.tap('#openSettings');
  const box = await p.locator('#options').boundingBox(), s0 = { x: box.x + 20, y: box.y + box.height - 40, id: 1 };
  await fingers('Start', s0); for (let i = 1; i <= 10; i++) await fingers('Move', { ...s0, y: s0.y - i * 30 }); await fingers('End');
  await until(p, () => document.getElementById('options').scrollTop > 0);
  await p.tap('#resume');
  await p.tap('#cls2'); await p.tap('#play'); await reach(p, 'maxhp');
  for (let i = 0; i < 8; i++) await mid('#slot' + i);
  // steer and jump with two thumbs at once
  const st = await mid('#stick', 1), z0 = (await hud(p)).z, up = { ...st, y: st.y - 55 };
  await fingers('Start', st); await fingers('Move', { ...st, y: st.y - 20 }); await fingers('Move', up);
  await reach(p, 'moving');
  const jump = await mid('#tJump', 2);
  await fingers('Start', up, jump); await reach(p, 'jumps');
  assert.equal(await p.getAttribute('#stickZone', 'aria-pressed'), 'true');
  await until(p, (z) => +document.getElementById('hud').dataset.z < z - 3, z0);
  await fingers('End');
  await until(p, () => !document.querySelector('[data-game-controls] [aria-pressed=true]'));
  // context action by touch: steer back to the Provost at (6.5, 91); the camera looks north
  for (let i = 0; i < 12 && await p.locator('#tAct').isHidden(); i++) {
    const h = await hud(p), dx = 6.5 - h.x, dz = 91 - h.z, d = Math.hypot(dx, dz) || 1, s = await mid('#stick', 1);
    await fingers('Start', s); await fingers('Move', { ...s, x: s.x + (dx / d) * 50, y: s.y + (dz / d) * 50 });
    await p.waitForSelector('#tAct:not([hidden])', { timeout: Math.min(1500, 300 + d * 100) }).catch(() => {}); await fingers('End');
    await p.waitForTimeout(400);
  }
  if (await p.locator('#tAct').isVisible()) { await p.tap('#tAct'); await p.waitForSelector('#dialog:not([hidden])'); await p.tap('#dlgOk'); await reach(p, 'accepted'); }
  else assert.fail('interact button never appeared');
  await p.tap('#slot6'); await reach(p, 'dodges');
  await p.tap('#slot5'); await reach(p, 'pacts');
  // cancelled touches release
  await fingers('Start', await mid('#stick', 5)); await fingers('Cancel');
  await until(p, () => !document.querySelector('[aria-pressed=true][id=stickZone]'));
  assert.equal(await p.evaluate(() => visualViewport.scale), 1);
  // landscape keeps every control on screen
  await p.setViewportSize({ width: 844, height: 390 });
  for (const s of ['#slot0', '#slot4', '#slot7', '#tTab', '#tJump', '#btnPause', '#stick']) { const c = await mid(s); assert.ok(c.x > 0 && c.x < 844 && c.y > 0 && c.y < 390, s); }
  await p.tap('#btnChar'); await p.waitForSelector('#sheet:not([hidden])'); await p.tap('#sheet .x');
  await p.tap('#btnPause'); await p.tap('#resume');
  await p.context().close();
  console.log('ok touch: scrolling, two-thumb play, context action, cancel, rotation');
}

async function duo() {
  const a = await open(), b = await open();
  await a.click('#cls1'); await b.click('#cls3');
  await a.click('#play'); await b.click('#play');
  await reach(a, 'online'); await reach(b, 'online'); await reach(a, 'peers'); await reach(b, 'peers');
  // invite and accept
  await a.keyboard.press('KeyP'); await a.locator('#sheet').getByRole('button', { name: 'Invite' }).first().click(); await a.keyboard.press('Escape');
  await b.click('#invYes', { timeout: 20000 });
  await reach(a, 'party', 2); await reach(b, 'party', 2);
  // shared world: damage dealt by one is seen by the other
  await a.keyboard.press('Tab'); await b.keyboard.press('Tab');
  await until(a, () => document.getElementById('hud').dataset.target === '0'); await until(b, () => document.getElementById('hud').dataset.target === '0');
  const full = (await hud(b)).thp;
  await a.keyboard.press('Digit1'); await reach(a, 'casts');
  await until(b, (f) => +document.getElementById('hud').dataset.thp < f, full);
  await b.keyboard.press('KeyR'); await reach(a, 'pacts'); await reach(b, 'pacts');
  // pausing leaves the realm; resuming regroups
  await b.click('#btnPause'); await reach(a, 'online'); await until(a, () => document.getElementById('hud').dataset.peers === '0');
  await b.click('#resume'); await reach(a, 'peers'); await reach(a, 'party', 2); await reach(b, 'party', 2);
  // text entry in the shared progress panel
  await b.click('#btnPause'); await b.click('#quit');
  await b.click('#labs-open'); await b.click('#labs-progress');
  assert.match(await b.textContent('#labs-current'), /Lifebinder 1/);
  await b.click('#labs-devices summary'); await b.fill('#labs-code', 'abc'); assert.equal(await b.inputValue('#labs-code'), 'abc');
  await a.context().close(); await b.context().close();
  console.log('ok multiplayer: presence, invite, shared damage, pact, leave and rejoin, saved roster');
}

// The high preset compiles its shaders, and multisampled light columns write no NaN or Inf into the HDR frame.
async function hdr() {
  const ctx = await browser.newContext({ viewport: { width: 640, height: 360 } });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(String(e)));
  p.on('console', (m) => { if (/Shader Error|GL_INVALID|CONTEXT_LOST/.test(m.text())) errors.push(m.text()); });
  await p.goto(base + (base.includes('?') ? '&' : '?') + 'trailer=1&manual&q=high&shot=levelup');
  await until(p, () => !!window.__BLOODCRAFT__, undefined, 90000);
  const bad = await p.evaluate(() => {
    const A = window.__BLOODCRAFT__, v = A.app.view, rt = v.post.scene, g = A.game;
    if (rt.texture.type !== 1016) return 0; // no half-float target on this device
    A.ff(0.4);
    for (let i = 0; i < 12; i++) v.fx.pillar(g.p.x + Math.sin(i) * 4, g.p.y + 1 + (i % 4), g.p.z + Math.cos(i) * 4, 0xffb040, 0.4 + (i % 3) * 0.5, 2 + i * 0.7, 3, 2, (i % 3) / 2);
    const px = new Uint16Array(rt.width * rt.height * 4); let n = 0;
    for (let f = 0; f < 3; f++) {
      A.ff(0.1); A.step(1 / 60);
      v.r.readRenderTargetPixels(rt, 0, 0, rt.width, rt.height, px);
      for (const h of px) if ((h & 0x7c00) === 0x7c00) n++;
    }
    return n;
  });
  assert.equal(bad, 0, 'non-finite pixels in the HDR frame');
  await ctx.close();
  console.log('ok hdr: multisampled effects stay finite');
}

try {
  if (!only || only === 'desktop') await desktop();
  if (!only || only === 'hdr') await hdr();
  if (!only || only === 'touch') await touch();
  if (!only || only === 'duo') await duo();
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
