// Real touch, keyboard, local co-op, two live profiles, a private kitchen,
// score publication, offline play and deterministic capture. Run against an
// empty serve-realtime. NO_PUBLISH=1 skips publishing a test score.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { DISHES } from '../../games/overcooked-duo/core/menu.js';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.KITCHEN_URL ?? 'http://localhost:8766/games/overcooked-duo/';
const only = process.env.ONLY;
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.env.CHROME_ARGS?.split(' ').filter(Boolean) ?? [])] });
const errors = [];
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
const desk = { viewport: { width: 1280, height: 720 } };
const small = { viewport: { width: 960, height: 540 } };
const MASKS = DISHES.map(d => d.mask);

async function open(opts, { offline = false, q = '?debug&q=min' } = {}) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  p.setDefaultTimeout(25000);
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
  if (!offline) await p.waitForFunction(() => !!window.oc.net.client);
  return p;
}
const ds = p => p.evaluate(() => ({ ...document.body.dataset }));
const until = (p, m, timeout) => p.waitForFunction(m => Object.entries(m).every(([k, v]) => document.body.dataset[k] === String(v)), m, { timeout }).catch(async e => {
  const seen = await p.evaluate(() => ({ ...document.body.dataset, chefs: JSON.stringify(window.oc?.K?.chefs.map(c => [c.x, c.z, c.fx, c.fz, c.target, c.held])) })).catch(() => ({}));
  throw new Error(`waiting for ${JSON.stringify(m)}: ${JSON.stringify(seen)} ${errors.join('; ')}`, { cause: e });
});
const touch = (s, type, ...pts) => s.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
const centre = async (p, sel) => { const b = await p.locator(sel).first().boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
const skipCount = async p => { await until(p, { screen: 'play' }); await p.evaluate(() => { const K = window.oc.K; K.t = Math.max(K.t, -0.01); }); await until(p, { phase: 'play' }); };
// Stand a chef beside tile (x, z), on the side given by (dx, dz).
const stand = (p, x, z, dx, dz, who = 0) => p.evaluate(([x, z, dx, dz, who]) => {
  const { K, ctrl } = window.oc, c = ctrl[who];
  Object.assign(c, { x: x + 0.5 + dx * 0.9, z: z + 0.5 + dz * 0.9, fx: -dx, fz: -dz, vx: 0, vz: 0, kx: 0, kz: 0, dashT: 0, lastTarget: -1 });
  K.retarget(c);
}, [x, z, dx, dz, who]);
// End the service, optionally after serving enough for three stars.
async function finish(p, win = true) {
  await p.evaluate(([win, masks]) => {
    const { K, me } = window.oc;
    K.t = Math.max(K.t, 0.1);
    const keep = me.held;
    while (win && K.rating() < 3) {
      const d = K.menu[0];
      K.orders.unshift(K.addOrder(d, true)); K.orders.pop();
      me.held = K.make('plate', { m: masks[d] });
      K.serve(me, K.serves[0]); K.returns.pop();
    }
    me.held = keep;
    K.t = K.len - 0.01;
  }, [win, MASKS]);
  await until(p, { screen: 'result' });
  await p.waitForTimeout(450);
}
const tapBtn = async (cdp, p, act, pad = 0) => { const [x, y] = await centre(p, `[data-pad="${pad}"] [data-act=${act}]`); await touch(cdp, 'touchStart', [x, y, 9]); await touch(cdp, 'touchEnd'); };
const section = async (name, fn) => { if (only && !name.includes(only)) return; await fn(); console.log('ok -', name); };

try {
  await section('phone offline: audio, scrolling, stick plus buttons, cancel, rotate, saved progress', async () => {
    const m = await open(phone, { offline: true });
    const cdp = await m.context().newCDPSession(m);
    await m.tap('#settings');
    await m.waitForFunction(() => window.sounds > 0);
    await m.waitForTimeout(400);
    await touch(cdp, 'touchStart', [30, 650]);
    for (let y = 630; y >= 330; y -= 20) await touch(cdp, 'touchMove', [30, y]);
    await touch(cdp, 'touchEnd');
    await m.waitForFunction(() => document.getElementById('settingsMenu').scrollTop > 50);
    await m.waitForTimeout(700);
    await m.selectOption('#oSpeed', '0.9');
    await m.selectOption('#oSpeed', '1');
    await m.tap('#settingsMenu [data-close]');
    await m.tap('#mute');
    assert.equal(await m.getAttribute('#mute', 'aria-pressed'), 'true');
    await m.tap('#mute');

    await m.tap('[data-partner=swap]');
    await m.tap('#play');
    await m.tap('#cook');
    await skipCount(m);
    const x0 = +(await ds(m)).x;
    // Portrait turns the kitchen: pushing down walks toward +x.
    await touch(cdp, 'touchStart', [100, 700, 1]);
    for (let i = 1; i <= 5; i++) await touch(cdp, 'touchMove', [100, 700 + i * 10, 1]);
    await m.waitForFunction(x0 => +document.body.dataset.x > x0 + 60, x0);
    const [bx, by] = await centre(m, '[data-pad="0"] [data-act=dash]');
    await touch(cdp, 'touchStart', [100, 750, 1], [bx, by, 2]);
    await until(m, { dashes: 1 });
    assert.ok(await m.evaluate(() => window.oc.me.ix > 0.5), 'stick still held while pressing a button');
    await touch(cdp, 'touchCancel');
    await m.waitForFunction(() => window.oc.me.ix === 0 && window.oc.me.iz === 0);
    assert.equal(await m.evaluate(() => visualViewport.scale), 1);
    assert.equal(await m.evaluate(() => document.querySelectorAll('.tbtn.down').length), 0);

    // Grab, chop, plate and serve with the touch buttons.
    await stand(m, 1, 0, 0, 1); await tapBtn(cdp, m, 'grab'); await until(m, { held: 'ing' });
    await stand(m, 5, 0, 0, 1); await tapBtn(cdp, m, 'grab'); await until(m, { held: '' });
    await tapBtn(cdp, m, 'use'); await until(m, { work: 1 });
    // The chef left behind keeps chopping.
    await tapBtn(cdp, m, 'swap'); await until(m, { me: 1 });
    await m.waitForFunction(() => window.oc.K.at(5, 0).item.c === 1);
    await tapBtn(cdp, m, 'swap'); await until(m, { me: 0 });
    await tapBtn(cdp, m, 'grab'); await until(m, { held: 'ing' });
    await stand(m, 0, 2, 1, 0); await tapBtn(cdp, m, 'grab'); await until(m, { held: '' });
    await tapBtn(cdp, m, 'grab'); await until(m, { held: 'plate' });
    await stand(m, 11, 2, -1, 0); await tapBtn(cdp, m, 'grab'); await until(m, { served: 1 });

    await m.tap('#pause');
    await until(m, { screen: 'paused' });
    const frozen = await m.evaluate(() => window.oc.K.t);
    await m.waitForTimeout(300);
    assert.equal(await m.evaluate(() => window.oc.K.t), frozen);
    await m.tap('#resume');
    await until(m, { screen: 'play' });

    await m.setViewportSize({ width: 844, height: 390 });
    await m.waitForFunction(() => !window.oc.view.portrait);
    await touch(cdp, 'touchStart', [150, 250, 1]);
    await touch(cdp, 'touchMove', [150, 300, 1]);
    await m.waitForFunction(() => window.oc.me.iz > 0.5);
    await touch(cdp, 'touchEnd');
    await m.setViewportSize({ width: 390, height: 844 });

    await finish(m);
    await until(m, { stars: 3 });
    await m.tap('#next');
    await m.tap('#cook');
    await until(m, { screen: 'play', level: 1 });
    await m.reload();
    await until(m, { screen: 'title', stars: 3, partner: 'swap' });
    await m.tap('#hats');
    await m.tap('#hatList button >> nth=1');
    assert.equal(await m.getAttribute('#hatList button >> nth=1', 'aria-pressed'), 'true');
    await m.tap('#hatMenu [data-close]');
    await m.tap('#levels');
    assert.ok(await m.isDisabled('[data-level="2"]'));
    await m.tap('[data-mode=local]');
    await m.tap('[data-level="1"]');
    await m.tap('#cook');
    await until(m, { mode: 'local', level: 1 });
    await skipCount(m);
    // Two players on one touch screen.
    const a = await centre(m, '[data-pad="0"] .stick'), b = await centre(m, '[data-pad="1"] .stick');
    await touch(cdp, 'touchStart', [...a, 1]);
    await touch(cdp, 'touchStart', [...a, 1], [...b, 2]);
    await touch(cdp, 'touchMove', [a[0] + 40, a[1], 1], [b[0] - 40, b[1], 2]);
    await m.waitForFunction(() => window.oc.ctrl[0].iz < -0.5 && window.oc.ctrl[1].iz > 0.5);
    await touch(cdp, 'touchEnd');
    await tapBtn(cdp, m, 'dash', 1);
    await m.waitForFunction(() => window.oc.ctrl[1].stats.dashes === 1 && window.oc.ctrl[0].stats.dashes === 0);

    await m.tap('#pause'); await m.tap('#quit');
    await m.tap('#online');
    assert.ok(await m.isDisabled('#host'));
    await m.tap('#quickJoin');
    await until(m, { mode: 'online', net: 'offline', level: 1 });
    await finish(m);
    await m.tap('#next');
    await until(m, { screen: 'play', level: 2 });
    await m.context().close();
  });

  await section('desktop: keyboard, rebinding, loss and retry, local co-op, published score', async () => {
    const a = await open(desk);
    await a.click('#labs-open');
    if (!process.env.NO_PUBLISH) await a.check('#labs-publish');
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
    await a.click('#bindList button >> nth=6');
    await a.keyboard.press('KeyX');
    assert.match(await a.textContent('#bindNote'), /X/);
    await a.click('#settingsMenu [data-close]');
    await a.click('[data-partner=swap]');
    await a.evaluate(() => document.activeElement?.blur());
    await a.keyboard.press('Enter');
    await a.waitForSelector('#briefMenu[open]');
    await a.keyboard.press('Enter');
    await skipCount(a);
    const x0 = +(await ds(a)).x;
    await a.keyboard.down('KeyD');
    await a.waitForFunction(x0 => +document.body.dataset.x > x0 + 100, x0);
    await a.keyboard.down('KeyA'); // newest direction wins
    await a.waitForFunction(() => window.oc.me.ix < 0);
    await a.keyboard.up('KeyA');
    await a.waitForFunction(() => window.oc.me.ix > 0);
    await a.keyboard.press('KeyX');
    await until(a, { dashes: 1 });
    await a.keyboard.up('KeyD');
    await stand(a, 3, 0, 0, 1);
    await a.keyboard.press('Space'); await until(a, { held: 'ing' });
    await stand(a, 6, 0, 0, 1);
    await a.keyboard.press('Space'); await a.keyboard.press('KeyE'); await until(a, { work: 1 });
    await a.waitForFunction(() => window.oc.K.at(6, 0).item.c === 1);
    await a.keyboard.press('Space');
    await stand(a, 8, 0, 0, 1);
    await a.keyboard.press('Space');
    await a.waitForFunction(() => window.oc.K.at(8, 0).item.n === 1);
    await a.keyboard.press('KeyQ'); await until(a, { me: 1 });
    await a.waitForFunction(() => window.oc.sound.cur?.i === 0 && window.oc.sound.cur.src.length === 2);
    await a.keyboard.press('Escape'); await until(a, { screen: 'paused' });
    await a.keyboard.press('Escape'); await until(a, { screen: 'play' });

    await finish(a, false);
    assert.ok(await a.isHidden('#next'));
    assert.ok((await a.textContent('#resNote')).length > 10);
    await a.keyboard.press('Enter');
    await until(a, { screen: 'play', level: 0, score: 0 });
    await skipCount(a);
    await finish(a);
    const end = await ds(a);
    assert.equal(end.stars, '3');
    if (!process.env.NO_PUBLISH) {
      await a.click('#labs-results');
      await a.waitForSelector(`#labs-rows li[data-score="${end.score}"]`);
      await a.click('#labs-close');
    }
    await a.click('#home');
    await until(a, { screen: 'title' });

    // Assisted runs still bank stars.
    await a.click('#settings'); await a.check('#oRelax'); await a.click('#settingsMenu [data-close]');
    await a.click('#local'); await a.click('#cook');
    await until(a, { mode: 'local', level: 1 });
    await skipCount(a);
    await a.keyboard.down('KeyS'); await a.keyboard.down('ArrowUp');
    await a.waitForFunction(() => window.oc.ctrl[0].iz > 0.5 && window.oc.ctrl[1].iz < -0.5);
    await a.keyboard.up('KeyS'); await a.keyboard.up('ArrowUp');
    // Player one throws rice across the divider and player two catches it.
    await stand(a, 1, 0, 0, 1);
    await a.keyboard.press('Space'); await until(a, { held: 'ing' });
    await a.evaluate(() => { const [p, q] = window.oc.ctrl; Object.assign(p, { x: 3.5, z: 3.5, fx: 1, fz: 0 }); Object.assign(q, { x: 7.5, z: 3.6 }); });
    await a.keyboard.press('KeyE');
    await a.waitForFunction(() => window.oc.ctrl[1].held?.k === 'ing');
    await a.keyboard.press('Slash');
    await a.waitForFunction(() => window.oc.ctrl[1].stats.dashes === 1);
    await finish(a);
    await until(a, { stars: 6 });
    await a.context().close();
  });

  await section('every kitchen renders', async () => {
    const a = await open(small, { offline: true });
    for (let i = 0; i < 6; i++) {
      await a.evaluate(i => { const g = window.oc; g.startRun(i, 'solo'); g.attachAI(g.K, g.me, 2); g.K.t = -0.01; }, i);
      await a.waitForFunction(() => window.oc.K.t > 1.5);
    }
    await a.context().close();
  });

  await section('two profiles: shared kitchen, synced actions, teamwork, leave and rejoin', async () => {
    const a = await open(small), b = await open(phone);
    const cdp = await b.context().newCDPSession(b);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: -1, uploadThroughput: -1 });
    await a.click('[data-chef="1"]');
    await a.click('#online'); await a.selectOption('#oLevel', '0'); await a.click('#quickJoin');
    await until(a, { net: 'open', me: 1 });
    await a.waitForFunction(() => !!window.oc.net.mirror);
    await b.tap('#online'); await b.tap('#quickJoin');
    await until(a, { net: 'live', peers: 1 });
    await until(b, { net: 'live', peers: 1, me: 0 });
    assert.equal((await ds(a)).seed, (await ds(b)).seed);
    await until(a, { phase: 'play' }); await until(b, { phase: 'play' });

    // A takes a lettuce and throws it to B, who catches it on the hub.
    await stand(a, 1, 0, 0, 1);
    await a.keyboard.press('Space');
    await b.waitForFunction(() => window.oc.K.chefs[1].held?.k === 'ing');
    await b.evaluate(() => Object.assign(window.oc.me, { x: 6.5, z: 2.5 }));
    await a.waitForFunction(() => Math.abs(window.oc.K.chefs[0].x - 6.5) < 0.2);
    await a.evaluate(() => Object.assign(window.oc.me, { x: 2.5, z: 2.5, fx: 1, fz: 0 }));
    await a.waitForTimeout(300);
    await a.keyboard.press('KeyE');
    await until(b, { held: 'ing' });
    await a.waitForFunction(() => window.oc.K.stats.catches === 1);
    // B chops it; A sees the work.
    await stand(b, 5, 0, 0, 1);
    await tapBtn(cdp, b, 'grab'); await until(b, { held: '' });
    await tapBtn(cdp, b, 'use');
    await a.waitForFunction(() => window.oc.K.at(5, 0).item?.c === 1);
    await tapBtn(cdp, b, 'grab'); await until(b, { held: 'ing' });
    await stand(b, 0, 2, 1, 0);
    await tapBtn(cdp, b, 'grab'); await until(b, { held: '' });
    await tapBtn(cdp, b, 'grab'); await until(b, { held: 'plate' });
    await stand(b, 11, 2, -1, 0);
    await tapBtn(cdp, b, 'grab');
    await until(a, { served: 1 }); await until(b, { served: 1 });
    assert.equal((await ds(a)).score, (await ds(b)).score);
    assert.equal(await a.evaluate(() => window.oc.K.stats.assists), 1);

    // A call-out crosses the wire.
    await a.evaluate(() => { const v = window.oc.view, h = v.handle.bind(v); v.handle = e => { if (e.type === 'emote') window.heard = true; h(e); }; });
    await tapBtn(cdp, b, 'emote');
    await a.waitForFunction(() => window.heard);

    await b.tap('#pause');
    await until(a, { net: 'open', peers: 0 });
    await b.tap('#resume');
    await until(b, { net: 'live', peers: 1 });
    await until(a, { net: 'live', peers: 1 });
    assert.equal((await ds(a)).seed, (await ds(b)).seed);
    // A silent hub falls back to local play mid-service, then rejoins.
    await b.evaluate(() => { const n = window.oc.net; n.heard -= 10000; n.step(0); });
    assert.ok(await b.evaluate(() => !!window.oc.net.local && window.oc.K.score > 0));
    await until(b, { net: 'live', peers: 1 });
    await a.context().close(); await b.context().close();
  });

  await section('private kitchen by invite code', async () => {
    const a = await open(small), b = await open(small);
    await a.click('#online'); await a.selectOption('#oLevel', '1'); await a.click('#host');
    await a.waitForFunction(() => document.getElementById('lobbyCode').textContent.length === 8);
    const code = await a.textContent('#lobbyCode');
    await b.click('#online');
    await b.click('#code'); await b.keyboard.type('abc'); await b.keyboard.press('Enter');
    assert.match(await b.textContent('#onlineErr'), /8 letters/);
    await b.fill('#code', 'ZZZZZZZZ'); await b.click('#joinBtn');
    await b.waitForFunction(() => /No kitchen/.test(document.getElementById('onlineErr').textContent));
    assert.match(errors.pop() ?? '', /not_found/);
    await b.fill('#code', code.toLowerCase()); await b.click('#joinBtn');
    await until(a, { net: 'live', peers: 1, level: 1, me: 0 });
    await until(b, { net: 'live', peers: 1, level: 1, me: 1 });
    await until(a, { phase: 'play' });
    await stand(a, 1, 0, 0, 1);
    await a.keyboard.press('Space');
    await b.waitForFunction(() => window.oc.K.chefs[0].held?.k === 'ing');
    await b.click('#pause'); await b.click('#quit');
    await until(a, { net: 'offline', held: 'ing', level: 1 });
    await a.context().close(); await b.context().close();
  });

  await section('capture hook is deterministic and offline', async () => {
    const f = await (await browser.newContext(small)).newPage();
    const net = [];
    f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    f.on('pageerror', e => errors.push(e.message));
    await f.goto(url + '?trailer=1&q=0');
    await f.waitForFunction(() => !!window.__TRAILER__);
    const take = () => f.evaluate(() => { const t = window.__TRAILER__; t.reset({ seed: 5, level: 2, skip: 5 }); t.step(1 / 60, 90); return { s: t.state(), n: t.events().map(e => e.type) }; });
    const one = await take(), two = await take();
    assert.deepEqual(one, two);
    assert.ok(Math.abs(one.s.t - 6.5) < 0.05);
    assert.deepEqual(net, []);
  });
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
