// Real touch, keyboard and mouse, a full season, two live profiles, score
// publication, offline play and deterministic capture.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.ASK_URL ?? 'http://localhost:8766/games/ask-the-ai/';
const only = process.env.ONLY, publish = !process.env.NO_PUBLISH;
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
const btn = (p, id, cid) => p.evaluate(([id, cid]) => { const b = window.gq.view.buttons.find(b => b.id === id && !b.back && (cid ? b.cid : !b.cid)); return [b.x + b.w / 2, b.y + b.h / 2]; }, [id, cid]);
const skipIntro = async p => { await p.evaluate(() => { window.gq.d.phaseT = Math.min(window.gq.d.phaseT, 0.01); }); await until(p, { phase: 'play' }); };
// Put a known dodge on the table and hold everything else still.
const stage = (p, o = { type: 'dodge', kind: 0 }) => p.evaluate(o => { const d = window.gq.d; d.frozen = true; d.clutter = []; d.ex = null; const ex = d.next(o); ex.t = 0.3; ex.fuse = 30; return ex.kind; }, o);
const win = p => p.evaluate(() => { const d = window.gq.d; if (d.phase === 'intro') d.begin(); d.stats.hits += 5; d.score += 1000; d.damage(1e6, 'hit'); });
const pin = async p => {
  await win(p); await p.waitForFunction(() => window.gq.d.pin.t > 0.2);
  await p.evaluate(() => { const d = window.gq.d; d.pin.x = 0; window.gq.act('grab'); window.gq.view.endT = 50; });
};
const section = async (name, fn) => { if (only && !name.includes(only)) return; await fn(); console.log('ok -', name); };

try {
  await section('phone offline: lessons, real multi-touch, scrolling, rotation, saved progress', async () => {
    const m = await open(phone, { offline: true });
    const cdp = await m.context().newCDPSession(m);
    await m.tap('#help');
    await m.waitForFunction(() => window.sounds > 0);
    await m.waitForTimeout(400);
    await touch(cdp, 'touchStart', [200, 650]);
    for (let y = 630; y >= 300; y -= 30) await touch(cdp, 'touchMove', [200, y]);
    await touch(cdp, 'touchEnd');
    await m.waitForFunction(() => document.getElementById('helpMenu').scrollTop > 50);
    await m.waitForTimeout(700);
    await m.tap('#helpMenu [data-close]');
    await m.tap('#mute'); assert.equal(await m.getAttribute('#mute', 'aria-pressed'), 'true'); await m.tap('#mute');

    await m.tap('#play');
    await until(m, { screen: 'play', mode: 'solo' });
    await skipIntro(m);
    await until(m, { ex: 'dodge', want: 0 });
    await m.waitForTimeout(300);
    await touch(cdp, 'touchStart', await btn(m, 'c1')); await touch(cdp, 'touchEnd');
    assert.equal((await ds(m)).misses, '0', 'lessons forgive');
    await m.waitForTimeout(200);
    await touch(cdp, 'touchStart', await btn(m, 'c0')); await touch(cdp, 'touchEnd');
    await until(m, { hits: 1 });

    // Two thumbs at once: counter and catch.
    await stage(m, { type: 'dodge', kind: 1 });
    await m.evaluate(() => { window.gq.d.spawn('slip', { slot: 0 }).life = 20; });
    await m.waitForTimeout(250);
    const a = await btn(m, 'c1'), g = await btn(m, 'grab');
    await touch(cdp, 'touchStart', [...a, 1]);
    await touch(cdp, 'touchStart', [...a, 1], [...g, 2]);
    await touch(cdp, 'touchMove', [a[0] + 5, a[1] + 3, 1], [...g, 2]);
    await touch(cdp, 'touchEnd');
    await m.waitForFunction(() => window.gq.d.stats.hits === 2 && window.gq.d.stats.slips === 1);
    // Tapping the pop-up itself, then a cancelled touch.
    await m.evaluate(() => { window.gq.d.spawn('popup', { slot: 0 }).life = 20; });
    await m.waitForTimeout(250);
    await touch(cdp, 'touchStart', await btn(m, 'grab', true)); await touch(cdp, 'touchCancel');
    await m.waitForFunction(() => window.gq.d.stats.swats === 1);
    assert.equal(await m.evaluate(() => visualViewport.scale), 1);

    await m.evaluate(() => { window.gq.d.heat = 100; });
    await touch(cdp, 'touchStart', await btn(m, 'grill')); await touch(cdp, 'touchEnd');
    await m.waitForFunction(() => window.gq.d.grilling);

    await m.tap('#pause'); await until(m, { screen: 'paused' });
    const t0 = await m.evaluate(() => window.gq.d.t); await m.waitForTimeout(300);
    assert.equal(await m.evaluate(() => window.gq.d.t), t0);
    await m.tap('#resume'); await until(m, { screen: 'play' });
    await m.setViewportSize({ width: 844, height: 390 });
    await m.waitForFunction(() => !window.gq.view.L.portrait);
    await m.evaluate(() => window.gq.d.stopGrill());
    await stage(m, { type: 'dodge', kind: 0 }); await m.waitForTimeout(200);
    await m.touchscreen.tap(...await btn(m, 'c0'));
    await until(m, { hits: 3 });
    await m.setViewportSize({ width: 390, height: 844 });

    // The finisher by tapping the stage.
    await win(m); await m.waitForFunction(() => window.gq.d.pin.t > 0.2);
    await m.evaluate(() => { window.gq.d.pin.tries = 2; });
    await m.touchscreen.tap(200, 400); await until(m, { phase: 'over' });
    await until(m, { screen: 'result', cleared: 1 });
    await m.waitForTimeout(500); await m.tap('#next'); await until(m, { screen: 'perks' });
    await m.waitForTimeout(600); await m.tap('.perk >> nth=1'); await until(m, { screen: 'play', round: 1, perks: 1 });
    await pin(m); await until(m, { screen: 'result', cleared: 2 });
    await m.reload(); await until(m, { screen: 'title', cleared: 2 });
    await m.tap('#files'); await m.tap('#fileBody button >> nth=1');
    assert.equal(await m.getAttribute('#fileBody button >> nth=1', 'aria-pressed'), 'true');
    await m.tap('[data-tab=clips]'); assert.ok(await m.locator('.clip:not(.off)').count() >= 1);
    await m.tap('#fileMenu [data-close]');
    await m.tap('#episodes'); assert.ok(await m.isDisabled('[data-ep="3"]'));
    await m.tap('[data-ep="2"]'); await until(m, { screen: 'play', round: 2, perks: 2 });
    await m.tap('#pause'); await m.tap('#quit');
    await m.tap('#live'); await until(m, { mode: 'live', net: 'offline', crew: 3 });
    await m.evaluate(() => { const r = window.gq.press.local; r.t = -0.01; });
    await until(m, { phase: 'play' });
    await m.evaluate(() => window.gq.press.local.end(true, 1));
    await until(m, { screen: 'podium' });
    assert.equal(await m.locator('#standings li').count(), 3);
    await m.tap('#skip'); await until(m, { screen: 'play', round: 1 });
    await m.context().close();
  });

  await section('desktop: keyboard, mouse, rebinding, retry, full season, ending, published score', async () => {
    const a = await open(desk);
    await a.click('#labs-open');
    if (publish) await a.check('#labs-publish');
    await a.click('#labs-progress'); await a.click('#labs-devices summary'); await a.click('#labs-code');
    await a.keyboard.type('asdf m');
    assert.equal(await a.inputValue('#labs-code'), 'asdf m');
    assert.equal(await a.getAttribute('#mute', 'aria-pressed'), 'false');
    await a.fill('#labs-code', ''); await a.click('#labs-close');
    await a.click('#settings'); await a.click('#binds summary'); await a.click('#bindList button >> nth=0');
    await a.keyboard.press('KeyQ'); assert.match(await a.textContent('#bindNote'), /Q/);
    await a.click('#setMenu [data-close]');
    await a.evaluate(() => document.activeElement?.blur());
    await a.keyboard.press('Enter'); await until(a, { screen: 'play' });
    await skipIntro(a);
    await stage(a, { type: 'dodge', kind: 0 }); await a.keyboard.press('KeyQ'); await until(a, { hits: 1 });
    await a.waitForTimeout(200);
    await stage(a, { type: 'dodge', kind: 1 }); await a.keyboard.press('Digit2'); await until(a, { hits: 2 });
    await a.waitForTimeout(200);
    await stage(a, { type: 'dodge', kind: 1 }); await a.mouse.click(...await btn(a, 'c0')); await until(a, { misses: 1, streak: 0 });
    await a.evaluate(() => window.gq.d.spawn('slip')); await a.keyboard.press('Space');
    await a.waitForFunction(() => window.gq.d.stats.slips === 1);
    await a.keyboard.press('Escape'); await until(a, { screen: 'paused' });
    await a.keyboard.press('Escape'); await until(a, { screen: 'play' });

    await a.evaluate(() => { window.gq.d.air = 0.05; });
    await until(a, { screen: 'result', total: 0 });
    assert.ok((await a.textContent('#resWhy')).length > 20);
    await a.waitForTimeout(500); await a.keyboard.press('Enter');
    await until(a, { screen: 'play', round: 0, hp: 100 });
    for (let r = 0; r < 5; r++) {
      await until(a, { screen: 'play', round: r, perks: r });
      if (r === 3) { // pick the real Frank with the mouse
        await skipIntro(a); await stage(a, { type: 'decoy', real: 1 }); await a.waitForTimeout(400);
        const [x, y, s] = await a.evaluate(() => window.gq.view.L.decoys[1]);
        await a.mouse.click(x, y - 150 * s);
        await a.waitForFunction(() => window.gq.d.stats.decoys === 1);
      }
      await pin(a);
      if (r === 4) break;
      await until(a, { screen: 'result' }); await a.waitForTimeout(450);
      await a.click('#next'); await until(a, { screen: 'perks' }); await a.waitForTimeout(400);
      await a.keyboard.press('Digit2');
    }
    await until(a, { screen: 'finale', shows: 1 });
    assert.equal(await a.locator('#askList button').count(), 3);
    await a.waitForTimeout(500); await a.click('[data-end="0"]');
    await until(a, { screen: 'ending', endings: 1 });
    for (let i = 0; i < 3; i++) { await a.waitForTimeout(400); await a.keyboard.press('Enter'); }
    await until(a, { screen: 'result' });
    const end = await ds(a);
    assert.equal(end.best, end.total);
    await a.waitForTimeout(500);
    if (publish) {
      await a.click('#labs-results');
      await a.waitForSelector(`#labs-rows li[data-score="${end.total}"]`);
      await a.click('#labs-close');
    }
    await a.click('#home'); await until(a, { screen: 'title' });
    await a.context().close();
  });

  await section('two profiles: one shared Frank, follow-ups, leaving and rejoining', async () => {
    const a = await open(desk), b = await open(phone);
    await a.click('#live'); await until(a, { net: 'open', crew: 3 });
    await a.waitForFunction(() => window.gq.press.hosted);
    await b.tap('#live');
    await until(a, { net: 'live', peers: 1 }); await until(b, { net: 'live', peers: 1 });
    assert.equal((await ds(a)).seed, (await ds(b)).seed);
    await until(a, { phase: 'play' }, 30000); await until(b, { phase: 'play' }, 30000);
    // Keep landing hits through the real input path until both sides see them.
    const fire = (p, q) => p.evaluate(q => {
      clearInterval(window.__f);
      window.__f = setInterval(() => {
        const s = window.gq.seat, d = s.duel;
        if (s.room.scrum) { const j = s.room.scrum.segs.findIndex((x, j) => !s.room.scrum.by[j]); if (j >= 0) window.gq.act('c' + s.room.scrum.segs[j]); return; }
        if (s.rescueTarget()) return window.gq.act('grab');
        if (d.hold || d.phase !== 'play') return;
        const ex = d.next({ type: 'dodge', kind: 1 }); ex.t = q ? (ex.g0 + ex.g1) / 2 : Math.max(0.2, ex.g0 - 0.3); if (!q && d.inGold(ex)) ex.g0 = ex.g1 = 99;
        d.lastPress = -9; window.gq.act('c1');
      }, 700);
    }, q);
    await fire(a, true); await a.waitForTimeout(500); await fire(b, false);
    for (const p of [a, b]) await p.waitForFunction(() => window.gq.seat.room.players.some(o => o.id > 0 && o.id !== window.gq.seat.id && o.hits >= 2 && o.pts > 0));
    await a.waitForFunction(() => window.gq.seat.me.helps > 0);
    assert.ok(+(await ds(b)).hp < 100);
    for (const p of [a, b]) await p.evaluate(() => clearInterval(window.__f));
    await b.tap('#pause'); await until(a, { net: 'open', peers: 0 });
    await b.tap('#resume'); await until(b, { net: 'live', peers: 1 }); await until(a, { net: 'live', peers: 1 });
    assert.equal((await ds(a)).seed, (await ds(b)).seed);
    await b.evaluate(() => { const c = window.gq.press; c.heard -= 10000; c.step(0); });
    assert.ok(await b.evaluate(() => !!window.gq.press.local && window.gq.screen === 'play'));
    await until(b, { net: 'live', peers: 1 });
    await a.context().close(); await b.context().close();
  });

  await section('capture hook is deterministic and offline', async () => {
    const f = await (await browser.newContext(desk)).newPage();
    const net = [];
    f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    f.on('pageerror', e => errors.push(e.message));
    await f.goto(url + '?trailer=1');
    await f.waitForFunction(() => !!window.__TRAILER__);
    const take = () => f.evaluate(() => { const t = window.__TRAILER__; t.reset({ seed: 5, round: 3, auto: true, skip: 4 }); t.step(1 / 60, 240); const one = { s: t.state(), n: t.events().length }; t.press({ seed: 2, auto: true, skip: 3 }); t.step(1 / 60, 60); return [one, t.state()]; });
    const one = await take();
    assert.deepEqual(one, await take());
    assert.ok(Math.abs(one[0].s.t - 8) < 1);
    assert.deepEqual(net, []);
  });
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
