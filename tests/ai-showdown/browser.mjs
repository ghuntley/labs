// Real touch, keyboard, a full cup, two live profiles, score publication,
// offline play and deterministic capture. Run against an empty serve-realtime.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.SHOWDOWN_URL ?? 'http://localhost:8766/games/ai-showdown/';
const only = process.env.ONLY;
const browser = await chromium.launch({ executablePath: process.env.CHROME });
const errors = [];
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
const desk = { viewport: { width: 1280, height: 720 } };

async function open(opts, { offline = false, q = '?debug' } = {}) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  p.setDefaultTimeout(20000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('websocket', ws => ws.on('framereceived', f => { if (String(f.payload).includes('"t":"error"')) errors.push('ws ' + f.payload); }));
  await p.addInitScript(() => {
    window.sounds = 0;
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...a) { if (this.buffer?.length > 1) window.sounds++; return start.apply(this, a); };
  });
  if (offline) await p.route('**/sdk/labs.js', r => r.abort());
  await p.goto(url + q);
  await p.waitForSelector('body[data-screen=title]');
  if (!offline) await p.waitForSelector('#labs-open', { state: 'attached' });
  return p;
}
const ds = p => p.evaluate(() => ({ ...document.body.dataset }));
const until = (p, m, timeout) => p.waitForFunction(m => Object.entries(m).every(([k, v]) => document.body.dataset[k] === String(v)), m, { timeout });
const touch = (s, type, ...pts) => s.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
const centre = async (p, sel) => { const b = await p.locator(sel).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
const skipCount = p => p.evaluate(() => { window.lc.m.t = Math.max(window.lc.m.t, -0.01); });
const win = (p, side = 0) => p.evaluate(side => { const m = window.lc.m; m.t = Math.max(m.t, 0.1); m.score[side] = m.target; m.score[1 - side] = 100; }, side);
const pilot = p => p.evaluate(() => {
  const g = window.lc;
  clearInterval(window.__pilot);
  window.__pilot = setInterval(() => { if (g.m && g.me && !g.m.over && g.m.t > 0) { g.me.ai.skill = 0.8; g.driveBot(g.m, g.me, 1 / 30); g.me.pilot = [g.me.ix, g.me.iy]; } }, 16);
  g.input.vector = () => { const v = g.me?.pilot ?? [0, 0]; return g.view.L.portrait ? [v[1], -v[0]] : v; };
});
const section = async (name, fn) => { if (only && !name.includes(only)) return; await fn(); console.log('ok -', name); };

try {
  await section('phone offline: audio, scrolling, stick plus buttons, cancel, rotate, saved progress', async () => {
    const m = await open(phone, { offline: true });
    const cdp = await m.context().newCDPSession(m);
    await m.tap('#help');
    await m.waitForFunction(() => window.sounds > 0);
    await m.waitForTimeout(400);
    await touch(cdp, 'touchStart', [200, 600]);
    for (let y = 580; y >= 300; y -= 20) await touch(cdp, 'touchMove', [200, y]);
    await touch(cdp, 'touchEnd');
    await m.waitForFunction(() => document.getElementById('helpMenu').scrollTop > 50);
    await m.waitForTimeout(600);
    await m.tap('#helpMenu [data-close]');
    await m.tap('#mute');
    assert.equal(await m.getAttribute('#mute', 'aria-pressed'), 'true');
    await m.tap('#mute');
    await m.tap('#settings');
    await m.selectOption('#oSpeed', '0.9');
    await m.selectOption('#oSpeed', '1');
    await m.tap('#settingsMenu [data-close]');

    await m.tap('#play');
    await until(m, { screen: 'play', mode: 'solo' });
    await skipCount(m);
    await until(m, { phase: 'play' });
    await m.evaluate(() => { window.lc.m.quiet = true; });
    const x0 = +(await ds(m)).x;
    // Portrait: pushing up runs toward Dario, which is +x in the arena.
    await touch(cdp, 'touchStart', [100, 700, 1]);
    for (let i = 1; i <= 5; i++) await touch(cdp, 'touchMove', [100, 700 - i * 12, 1]);
    await m.waitForFunction(x0 => +document.body.dataset.x > x0 + 80, x0);
    const [bx, by] = await centre(m, '#tBoost'), [px, py] = await centre(m, '#tPost');
    await touch(cdp, 'touchStart', [100, 640, 1], [bx, by, 2]);
    await until(m, { boosts: 1 });
    await touch(cdp, 'touchStart', [100, 640, 1], [bx, by, 2], [px, py, 3]);
    await m.waitForFunction(() => window.lc.me.postCd > 0);
    assert.ok(await m.evaluate(() => window.lc.me.ix > 0.5), 'stick still held while pressing buttons');
    await touch(cdp, 'touchCancel');
    await m.waitForFunction(() => window.lc.me.ix === 0 && window.lc.me.iy === 0);
    assert.equal(await m.evaluate(() => visualViewport.scale), 1);
    assert.equal(await m.evaluate(() => document.querySelectorAll('.tbtn.down').length), 0);

    await m.tap('#pause');
    await until(m, { screen: 'paused' });
    const frozen = await m.evaluate(() => window.lc.m.t);
    await m.waitForTimeout(300);
    assert.equal(await m.evaluate(() => window.lc.m.t), frozen);
    await m.tap('#resume');
    await until(m, { screen: 'play' });

    await m.setViewportSize({ width: 844, height: 390 });
    await m.waitForFunction(() => !window.lc.view.L.portrait);
    await touch(cdp, 'touchStart', [150, 250, 1]);
    await touch(cdp, 'touchMove', [150, 300, 1]);
    await m.waitForFunction(() => window.lc.me.iy > 0.5);
    await touch(cdp, 'touchEnd');
    await m.setViewportSize({ width: 390, height: 844 });

    await win(m);
    await until(m, { screen: 'result', cleared: 1 });
    await m.waitForTimeout(500);
    await m.tap('#next');
    await until(m, { screen: 'perks' });
    await m.waitForTimeout(500);
    await m.tap('.perk >> nth=1');
    await until(m, { screen: 'play', round: 1, perks: 1 });
    await m.reload();
    await until(m, { screen: 'title', cleared: 1 });
    await m.tap('#wardrobe');
    await m.tap('#lookList button >> nth=1');
    assert.equal(await m.getAttribute('#lookList button >> nth=1', 'aria-pressed'), 'true');
    await m.tap('#wardrobeMenu [data-close]');
    await m.tap('#rounds');
    assert.ok(await m.isDisabled('[data-round="2"]'));
    await m.tap('[data-round="1"]');
    await until(m, { screen: 'play', round: 1, perks: 1 });
    await m.tap('#pause'); await m.tap('#quit');
    await m.tap('#coop');
    await until(m, { mode: 'coop', net: 'offline', crew: 2 });
    await skipCount(m); await win(m);
    await until(m, { screen: 'podium' });
    assert.equal(await m.locator('#standings li').count(), 2);
    await m.tap('#skip');
    await until(m, { screen: 'play', round: 1 });
    await m.context().close();
  });

  await section('desktop: keyboard, mouse, rebinding, loss and retry, full cup, published score', async () => {
    const a = await open(desk);
    await a.click('#labs-open');
    await a.check('#labs-publish');
    await a.click('#labs-progress');
    await a.click('#labs-devices summary');
    await a.click('#labs-code');
    await a.keyboard.type('wasd m');
    assert.equal(await a.inputValue('#labs-code'), 'wasd m');
    assert.equal(await a.getAttribute('#mute', 'aria-pressed'), 'false');
    await a.fill('#labs-code', '');
    await a.click('#labs-close');
    await a.click('#settings');
    await a.click('#binds summary');
    await a.click('#bindList button >> nth=5');
    await a.keyboard.press('KeyQ');
    assert.match(await a.textContent('#bindNote'), /Q/);
    await a.click('#settingsMenu [data-close]');
    await a.evaluate(() => document.activeElement?.blur());
    await a.keyboard.press('Enter');
    await until(a, { screen: 'play' });
    await skipCount(a); await until(a, { phase: 'play' });
    await a.evaluate(() => { window.lc.m.quiet = true; });
    const x0 = +(await ds(a)).x;
    await a.keyboard.down('KeyD');
    await a.waitForFunction(x0 => +document.body.dataset.x > x0 + 150, x0);
    await a.keyboard.down('KeyA'); // newest direction wins
    await a.waitForFunction(() => window.lc.me.ix < 0);
    await a.keyboard.up('KeyA');
    await a.waitForFunction(() => window.lc.me.ix > 0);
    await a.keyboard.press('Space');
    await until(a, { boosts: 1 });
    await a.keyboard.up('KeyD');
    await a.keyboard.press('KeyQ');
    await a.waitForFunction(() => window.lc.me.postCd > 0);
    await a.mouse.click(700, 400, { button: 'right' });
    await until(a, { boosts: 2 });
    await a.evaluate(() => { window.lc.me.postCd = 0; });
    await a.mouse.click(900, 300);
    await a.waitForFunction(() => window.lc.me.postCd > 0);
    await a.waitForFunction(() => window.lc.me.stats.grabs > 0);
    await a.keyboard.press('Escape'); await until(a, { screen: 'paused' });
    await a.keyboard.press('Escape'); await until(a, { screen: 'play' });

    await win(a, 1);
    await until(a, { screen: 'result', total: 0 });
    assert.ok((await a.textContent('#resWhy')).length > 10);
    await a.waitForTimeout(500);
    await a.keyboard.press('Enter');
    await until(a, { screen: 'play', round: 0, a: 0 });
    for (let r = 0; r < 5; r++) {
      await until(a, { screen: 'play', round: r, perks: r });
      await win(a);
      await until(a, { phase: 'over' });
      await a.waitForTimeout(900);
      await a.keyboard.press('Space');
      await until(a, { screen: 'result' });
      if (r === 4) break;
      await a.waitForTimeout(450);
      await a.click('#next');
      await until(a, { screen: 'perks' });
      await a.waitForTimeout(400);
      await a.keyboard.press('Digit2');
    }
    const end = await ds(a);
    assert.equal(end.cups, '1'); assert.equal(end.best, end.total);
    await a.waitForTimeout(500);
    await a.click('#labs-results');
    await a.waitForSelector(`#labs-rows li[data-score="${end.total}"]`);
    await a.click('#labs-close');
    await a.click('#home');
    await until(a, { screen: 'title' });
    await a.context().close();
  });

  await section('two profiles: shared arena, synced score, teamwork, leave and rejoin', async () => {
    const a = await open(desk), b = await open(phone);
    await a.click('#coop');
    await until(a, { net: 'open', crew: 2 });
    await a.waitForFunction(() => !!window.lc.crew.mirror);
    await b.tap('#coop');
    await until(a, { net: 'live', peers: 1, crew: 2 });
    await until(b, { net: 'live', peers: 1, crew: 2 });
    assert.equal((await ds(a)).seed, (await ds(b)).seed);
    await until(a, { phase: 'play' }); await until(b, { phase: 'play' });
    // Movement crosses the wire.
    await b.evaluate(() => { const me = window.lc.me; me.x = 700; me.y = 600; me.stuckT = 0; });
    await a.waitForFunction(() => window.lc.m.players.some(q => q !== window.lc.me && Math.hypot(q.x - 700, q.y - 600) < 30));
    // A post fired by B shows up on A's screen. The hub allows one every few seconds.
    await a.evaluate(() => { const v = window.lc.view, h = v.handle.bind(v); v.handle = e => { if (e.type === 'post' || e.type === 'viral') window.sawPost = true; h(e); }; });
    await b.evaluate(() => { window.__post = setInterval(() => { const { m, me } = window.lc; me.postCd = 0; me.stuckT = 0; m.tryPost(me); }, 1000); });
    await a.waitForFunction(() => window.sawPost);
    await b.evaluate(() => clearInterval(window.__post));

    await pilot(a); await pilot(b);
    // Each side sees the other's contribution arrive through the hub.
    for (const p of [a, b]) await p.waitForFunction(() => window.lc.m.players.some(q => q !== window.lc.me && q.banked > 20), null, { timeout: 40000 });
    assert.ok(+(await ds(a)).a > 0 && +(await ds(b)).a > 0);
    await b.tap('#pause');
    await until(a, { net: 'open', peers: 0 });
    await b.tap('#resume');
    await until(b, { net: 'live', peers: 1 });
    await until(a, { net: 'live', peers: 1 });
    assert.equal((await ds(a)).seed, (await ds(b)).seed);
    // A silent hub falls back to local play mid-round, then rejoins.
    await b.evaluate(() => { window.lc.crew.heard -= 10000; window.lc.crew.step(0); });
    assert.ok(await b.evaluate(() => !!window.lc.crew.local && window.lc.m.score[0] > 0));
    await until(b, { net: 'live', peers: 1 });
    await a.context().close(); await b.context().close();
  });

  await section('capture hook is deterministic and offline', async () => {
    const f = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
    const net = [];
    f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    f.on('pageerror', e => errors.push(e.message));
    await f.goto(url + '?trailer=1');
    await f.waitForFunction(() => !!window.__TRAILER__);
    const take = () => f.evaluate(() => { const t = window.__TRAILER__; t.reset({ seed: 5, venue: 2, crew: 3, skip: 5 }); t.step(1 / 60, 90); return { s: t.state(), n: t.events().length }; });
    const one = await take(), two = await take();
    assert.deepEqual(one, two);
    assert.ok(Math.abs(one.s.t - 6.5) < 0.05);
    assert.deepEqual(net, []);
  });
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
