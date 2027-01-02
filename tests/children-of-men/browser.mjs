// Real keyboard, mouse and multi-touch input, voices, two live profiles, saves, resuming,
// leaderboard, offline play and deterministic capture.
// Needs serve-realtime, CHROME and playwright-core on NODE_PATH.
// WEBKIT=1 (or a path to WebKit) runs the iPhone and iPad checks in Safari's engine instead.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium, webkit, devices } = createRequire(import.meta.url)('playwright-core');
const url = process.env.COM_URL ?? 'http://localhost:8766/games/children-of-men/';
const WK = process.env.WEBKIT;
const only = process.env.ONLY ?? (WK ? 'safari' : null), live = !!process.env.COM_SMOKE; // smoke runs publish no scores
const browser = WK ? await webkit.launch(WK === '1' ? {} : { executablePath: WK })
  : await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.env.GL_ARGS?.split(' ') ?? [])] });
const errors = [];
const desk = { viewport: { width: 1280, height: 720 } }, small = { viewport: { width: 800, height: 450 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };

const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const wait = (p, fn, arg) => p.waitForFunction(fn, arg);
const ev = (p, fn, arg) => p.evaluate(fn, arg);
const want = k => (only ? only.split(',').includes(k) : k !== 'safari');
async function open(opts = desk, { offline = false, query = '?debug&q=min' } = {}) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  p.setDefaultTimeout(60000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query);
  if (!query.includes('trailer')) { await screen(p, 'title'); await wait(p, () => window.COM); }
  return p;
}
const playing = (p, i = -1) => wait(p, i => COM.screen === 'play' && COM.game?.mode === 'play' && (i < 0 || +document.getElementById('hud').dataset.scene === i), i);
// Pass over steps until one of the given kind.
const until = (p, k) => ev(p, k => {
  const g = COM.game; g.auto = false;
  for (let n = 0; n < 3000 && g.mode === 'play' && g.step.k !== k && g.step.kind !== k; n++) {
    if (g.step.k === 'do') g.update(1 / 10, {}); else if (g.dlg?.kind === 'choose') g.pick(0); else g.pass();
  }
  return g.step?.k;
}, k);
const go = async (p, i, k) => { await ev(p, i => COM.launch(i), i); await playing(p, i); if (k) await until(p, k); };
const toItem = p => ev(p, () => { const g = COM.game, it = g.items.find(i => !i.done && !i.opt && i.lines.length) || g.items.find(i => !i.done && !i.opt); g.me.b.place({ ...g.w.free({ ...it.p }), ry: 0 }); return it.i; });
const finish = p => ev(p, () => { const g = COM.game; g.si = g.ch.scenes.length - 1; g.endScene(); });
const pos = p => ev(p, () => [COM.game.me.b.x, COM.game.me.b.z]);
const moved = (p, [x, z], d = 0.6) => wait(p, ([x, z, d]) => Math.hypot(COM.game.me.b.x - x, COM.game.me.b.z - z) > d, [x, z, d]);
const ready = p => wait(p, () => COM.game.dlg?.t > 0.3);
// Text drawn over the middle of the picture, and controls that fall off the screen or under one another.
const layout = p => ev(p, () => {
  const W = innerWidth, H = innerHeight, hud = document.getElementById('hud'), bad = [];
  const core = [W * 0.36, H * 0.38, W * 0.64, H * 0.62];
  const seen = e => e.checkVisibility ? e.checkVisibility({ opacityProperty: true, visibilityProperty: true, checkOpacity: true }) : e.getClientRects().length > 0;
  const walk = document.createTreeWalker(hud, NodeFilter.SHOW_TEXT), range = document.createRange();
  for (let n; (n = walk.nextNode());) {
    if (!n.data.trim() || !seen(n.parentElement)) continue;
    range.selectNodeContents(n);
    const clip = n.parentElement.closest('.scroll, #choices')?.getBoundingClientRect();
    for (const r of range.getClientRects()) {
      if (clip && (r.top >= clip.bottom || r.bottom <= clip.top)) continue;
      if (r.right > core[0] && r.left < core[2] && r.bottom > core[1] && r.top < core[3]) { bad.push('middle: ' + n.data.slice(0, 40)); break; }
      if (r.left < -1 || r.right > W + 1 || r.top < -1 || r.bottom > H + 1) { bad.push('offscreen: ' + n.data.slice(0, 40)); break; }
    }
  }
  for (const b of hud.querySelectorAll('button')) {
    if (!seen(b)) continue;
    const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, clip = b.closest('.scroll, #choices')?.getBoundingClientRect();
    if (clip && (y > clip.bottom || y < clip.top)) continue;
    if (b.closest('#result') === null && !document.getElementById('result').hidden) continue;
    if (!b.contains(document.elementFromPoint(x, y))) bad.push('covered: ' + (b.id || b.textContent.slice(0, 30)));
  }
  const boxes = ['tl', 'tr', 'dock', 'dash', 'pads', 'talkbox', 'talkbar'].map(id => document.getElementById(id)).filter(e => seen(e) && !e.parentElement.closest('#tr')).map(e => {
    const kids = e.id === 'dock' || e.id === 'tl' ? [...e.children].filter(seen).map(k => k.getBoundingClientRect()).filter(r => r.height) : [e.getBoundingClientRect()];
    return [e.id, kids];
  });
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++)
    if (boxes[i][1].some(a => boxes[j][1].some(b => a.width && b.width && a.left < b.right - 2 && b.left < a.right - 2 && a.top < b.bottom - 2 && b.top < a.bottom - 2))) bad.push(`overlap: ${boxes[i][0]} ${boxes[j][0]}`);
  return bad;
});

try {
  if (want('desk')) {
    const a = await open();
    assert.equal(await ev(a, () => !!COM.sound.c), false, 'no audio before a gesture');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close'); }
    await a.click('#settings'); await a.fill('#o-shake', '0'); await a.fill('#o-voice', '0.8'); await a.click('#o-auto');
    await a.keyboard.press('Escape'); await wait(a, () => !document.querySelector('dialog[open]'));
    await a.click('#m-solo'); await a.click('#play'); await playing(a, 0);
    assert.equal(await a.textContent('#net'), 'Solo'); assert.equal(await ev(a, () => COM.stage.opts.shake), 0);
    await wait(a, () => COM.sound.c?.state === 'running' && COM.sound.cur);
    await a.waitForSelector('#card:not([hidden])');
    await wait(a, () => COM.voices.cur && COM.sound.duck); // the title card is read aloud
    await ready(a); await a.click('#card'); await a.waitForSelector('#talk:not([hidden])');
    await wait(a, () => COM.voices.cur?.l === COM.game.dlg.cur);
    assert.ok(await ev(a, () => Math.abs(COM.game.dlg.dur - COM.voices.cur.c.b.duration) < 0.2 && !!COM.game.dlg.cur.mood));
    await ready(a); await a.keyboard.press('Space'); await wait(a, () => COM.game.dlg?.i === 1 || COM.game.step.k !== 'say');
    if (await ev(a, () => !!COM.game.dlg)) await a.click('#skiptalk');
    await until(a, 'explore'); await wait(a, () => !COM.voices.cur);

    await toItem(a); await a.waitForSelector('#prompt:not([hidden])');
    await a.keyboard.press('KeyE'); await wait(a, () => COM.game.got === 1);
    await a.waitForSelector('#talk:not([hidden])'); await ready(a); await a.click('#next'); await wait(a, () => !COM.game.dlg || COM.game.dlg.i > 0);
    await ev(a, () => COM.game.skipTalk());
    await a.keyboard.press('Tab'); await a.waitForSelector('#dlg-journal[open] #jbody p.n'); await a.click('#dlg-journal [data-close]');
    await screen(a, 'paused'); const frozen = await ev(a, () => COM.game.time); await a.waitForTimeout(300); assert.equal(await ev(a, () => COM.game.time), frozen);
    await a.keyboard.press('Escape'); await screen(a, 'play');

    await until(a, 'act'); await a.waitForSelector('#game-act:not([hidden])');
    await ev(a, () => { const c = COM.game.ch_, u = c.update.bind(c); c.update = (dt, i) => { if (!c.hits) c.pos = c.zone; u(dt, i); }; });
    await a.keyboard.press('KeyE'); await wait(a, () => COM.game.ch_.hits === 1);
    await until(a, 'doc'); await a.waitForSelector('#doc:not([hidden])'); await ready(a); await a.click('#docclose');
    await until(a, 'choose'); await a.waitForSelector('#choices button'); await ready(a); await a.keyboard.press('Digit2'); await wait(a, () => COM.game.dlg?.kind !== 'choose');
    await finish(a); await a.waitForSelector('#result:not([hidden])');
    await a.click('#rgo'); await playing(a, 4);

    await go(a, 17, 'go');
    const p0 = await pos(a); await a.keyboard.down('KeyW'); await moved(a, p0); await a.keyboard.up('KeyW');
    const y0 = await ev(a, () => COM.stage.yaw);
    await a.mouse.move(600, 300); await a.mouse.down(); await a.mouse.move(700, 300, { steps: 5 }); await a.mouse.up();
    await wait(a, y => Math.abs(COM.stage.yaw - y) > 0.2, y0);

    await a.click('#pause'); await a.click('#tochapters'); await screen(a, 'select');
    assert.equal(await a.locator('#chaplist li').count(), 33); assert.equal(await a.locator('#chaplist li.done').count(), 1);
    await a.click('[data-ch="16"]'); await playing(a, 47);
    await until(a, 'debate'); await ev(a, () => COM.game.skipTalk());
    await a.waitForSelector('#choices button'); await ready(a);
    const best = await ev(a, () => COM.game.ch_.best());
    await a.click(`#choices [data-pick="${best}"]`); await a.waitForSelector('#verdict.q2');
    await wait(a, () => COM.voices.cur); // the chosen answer is spoken
    await ev(a, () => COM.game.fail('Test failure')); await a.waitForSelector('#result.lost:not([hidden])');
    await a.click('#rgo'); await wait(a, () => COM.game.mode === 'play' && COM.game.fails === 1);

    await go(a, 30, 'drive'); await a.keyboard.down('KeyW'); await wait(a, () => COM.game.ch_.car.v > 3); await a.keyboard.up('KeyW');
    await go(a, 44, 'stealth'); await a.keyboard.press('KeyC'); await wait(a, () => COM.game.sneak);
    await a.keyboard.press('KeyQ'); await wait(a, () => COM.game.ch_.lure);
    await go(a, 5, 'aim'); await a.mouse.click(640, 360); await wait(a, () => COM.game.ch_.shots === 1);
    await go(a, 91); await finish(a); await a.click('#rgo'); await screen(a, 'ending');
    await a.click('#ehome'); await screen(a, 'title');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close'); }
    await a.reload(); await screen(a, 'title');
    assert.match(await a.textContent('#record'), /2\/33 chapters/); assert.equal(await a.textContent('#playlabel'), 'Continue');
    await a.context().close();
    console.log('desktop: audio, voices, settings, interaction, diary, pause, timing, choice, movement, look, chapters, debate, retry, driving, stealth, aim, ending, saves OK');
  }

  if (want('resume')) {
    for (const offline of [false, true]) {
      const r = await open(small, { offline });
      assert.equal(await r.textContent('#playlabel'), 'Begin');
      await r.click('#play'); await playing(r, 0); await until(r, 'explore');
      await ev(r, () => { const g = COM.game; g.use(g.items[0]); g.skipTalk(); });
      await wait(r, () => JSON.parse(localStorage.getItem('children-of-men.bookmark-v1'))?.items?.length === 1);
      await r.reload(); await screen(r, 'title'); await wait(r, () => document.getElementById('playlabel').textContent === 'Continue');
      await r.click('#play'); await playing(r, 0);
      assert.deepEqual(await ev(r, () => [COM.game.step.k, COM.game.got]), ['explore', 1]);
      await go(r, 91, 'debate'); await ev(r, () => { const g = COM.game; g.skipTalk(); g.pick(g.ch_.best()); g.skipTalk(); });
      await r.click('#pause'); assert.match(await r.textContent('#pausenote'), /saved/); await r.click('#quit'); await screen(r, 'title');
      await r.reload(); await screen(r, 'title'); await r.click('#play'); await playing(r, 91);
      assert.deepEqual(await ev(r, () => [COM.game.step.k, COM.game.ch_.i, !!COM.stage.figs.xan]), ['debate', 1, true]);
      await r.context().close();
    }
    console.log('resume: mid-scene autosave survives reload, online and offline OK');
  }

  if (want('touch')) {
    const m = await open(phone, { offline: true });
    const cdp = await m.context().newCDPSession(m);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const mid = async (sel, id = 1) => { const b = await m.locator(sel).boundingBox(); assert.ok(b.width >= 44 && b.height >= 44, sel); return [b.x + b.width / 2, b.y + b.height / 2, id]; };
    await m.tap('#help'); await m.waitForSelector('#dlg-help[open]');
    await touch('touchStart', [195, 650]); for (let y = 640; y > 250; y -= 20) await touch('touchMove', [195, y]); await m.waitForTimeout(200); await touch('touchEnd');
    await wait(m, () => document.querySelector('#dlg-help .scroll').scrollTop > 50);
    await m.tap('#dlg-help [data-close]');
    await m.tap('#play'); await playing(m, 0);
    await wait(m, () => document.getElementById('net').textContent === 'Offline');
    await ev(m, () => { COM.game.auto = false; });
    await ready(m); await m.tap('#card'); await m.waitForSelector('#talk:not([hidden])'); assert.ok(await m.isHidden('#touch'));
    await ready(m); await m.tap('#line'); await wait(m, () => COM.game.dlg?.i === 1 || COM.game.step.k !== 'say');

    await go(m, 44, 'stealth'); await ev(m, () => { COM.game.ch_.grace = 1e9; });
    const act = await mid('#t-act', 1), p0 = await pos(m);
    await touch('touchStart', [90, 700]); await touch('touchMove', [90, 680]); await touch('touchMove', [90, 650]);
    await touch('touchStart', [90, 650], act);
    await moved(m, p0); await wait(m, () => COM.input.touch.held.has('act'));
    assert.equal(await m.getAttribute('#t-act', 'aria-pressed'), 'true');
    await touch('touchEnd'); await wait(m, () => COM.input.touch.x === 0 && !COM.input.touch.held.size);
    await touch('touchStart', await mid('[data-act=sneak]')); await touch('touchEnd'); await wait(m, () => COM.game.sneak);
    await touch('touchStart', await mid('[data-act=alt]')); await touch('touchEnd'); await wait(m, () => COM.game.ch_.lure);
    await touch('touchStart', [90, 700]); await touch('touchMove', [120, 650]); await touch('touchCancel');
    await wait(m, () => COM.input.touch.x === 0 && !document.getElementById('stick').classList.contains('on'));
    assert.equal(await ev(m, () => visualViewport.scale), 1);
    const y0 = await ev(m, () => COM.stage.yaw);
    await touch('touchStart', [300, 450]); for (let x = 290; x > 200; x -= 15) await touch('touchMove', [x, 450]); await touch('touchEnd');
    await wait(m, y => Math.abs(COM.stage.yaw - y) > 0.2, y0);

    await m.tap('#pause svg'); await screen(m, 'paused');
    await m.tap('#settings2'); await m.tap('#o-invert'); assert.equal(await ev(m, () => COM.prefs.invert), true);
    await m.tap('#dlg-settings [data-close]'); await m.tap('#resume'); await screen(m, 'play');
    await m.setViewportSize({ width: 844, height: 390 }); await wait(m, () => COM.hud.w === 844);
    for (const id of ['#t-act', '[data-act=alt]', '[data-act=sneak]', '#pause', '#journalbtn']) {
      const [x, y] = await mid(id);
      assert.ok(await ev(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`);
    }
    await m.setViewportSize({ width: 390, height: 844 }); await wait(m, () => COM.hud.w === 390);
    await go(m, 1, 'explore'); await toItem(m); await m.tap('#prompt'); await m.waitForSelector('#talk:not([hidden])');
    await ready(m); await m.tap('#next'); await wait(m, () => !COM.game.dlg || COM.game.dlg.i > 0);
    await go(m, 36, 'hold');
    await touch('touchStart', await mid('#t-act')); await wait(m, () => COM.game.ch_.v > 0.3); await touch('touchEnd'); await wait(m, () => !COM.input.touch.held.size);
    await go(m, 11, 'balance'); await ev(m, () => { COM.game.ch_.drift = 0; });
    await touch('touchStart', [280, 600]); await touch('touchMove', [220, 600]); await wait(m, () => COM.game.ch_.v < -0.15); await touch('touchEnd');
    await go(m, 30, 'drive');
    await touch('touchStart', [90, 700]); await touch('touchMove', [90, 640]); await wait(m, () => COM.game.ch_.car.v > 2); await touch('touchEnd');

    await m.tap('#pause'); await m.tap('#quit'); await screen(m, 'title');
    await m.tap('#chapters'); await m.tap('[data-ch="11"]'); await playing(m, 41);
    await until(m, 'debate'); await m.tap('#skiptalk').catch(() => {}); await ev(m, () => COM.game.skipTalk());
    await m.waitForSelector('#choices button'); await ready(m); await m.tap('#choices button >> nth=0'); await wait(m, () => COM.game.ch_.phase === 'reply');
    await m.context().close();
    console.log('touch: scrolling, dialogue, move+act, sneak, distract, cancel, look, settings, landscape, prompt, hold, balance, drive, chapters, offline OK');
  }

  if (want('layout')) {
    const sizes = [[1280, 720, 0], [1920, 1080, 0], [390, 844, 1], [844, 390, 1], [360, 640, 1], [667, 375, 1], [820, 1180, 1], [1180, 820, 1]];
    const faults = [];
    for (const touch of [0, 1]) {
      const mine = sizes.filter(s => s[2] === touch);
      const p = await open({ viewport: { width: mine[0][0], height: mine[0][1] }, ...(touch ? { hasTouch: true, isMobile: true } : {}) }, { offline: true });
      const check = async what => {
        for (const [width, height] of mine) {
          await p.setViewportSize({ width, height }); await wait(p, ([w, h]) => COM.hud.w === w && COM.hud.h === h, [width, height]);
          await ev(p, () => { const g = COM.game; COM.hud.shown = null; COM.hud.overShown = null; if (g.dlg) g.dlg.t = 0.5; COM.hud.update(g, 0, COM.input.device, false); for (const a of document.getAnimations()) if (a.effect?.getComputedTiming().endTime !== Infinity) a.finish(); });
          for (const f of await layout(p)) faults.push(`${width}x${height} ${what}: ${f}`);
          if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${what}-${width}x${height}.png` });
        }
      };
      const long = 'The rain had stopped over the meadow, and for a while nobody spoke at all; then, quite suddenly, the bell began to ring across the water.';
      const over = () => ev(p, t => { const g = COM.game; g.overQ = []; g.overCur = { who: '', text: t, dur: 1e6, t: 1e6 }; }, long);
      await go(p, 4); await until(p, 'card'); await check('card');
      await go(p, 47, 'debate'); await ev(p, t => { const g = COM.game; g.dlg.cur = { ...g.dlg.cur, text: t }; g.dlg.dur = 1e6; COM.hud.text('verdict', 'Well judged'); }, long); await check('talk');
      await ev(p, () => { COM.game.skipTalk(); COM.game.assist = true; }); await check('ask');
      await go(p, 45, 'doc'); await check('doc');
      await go(p, 1, 'explore'); await toItem(p); await p.waitForSelector('#prompt:not([hidden])'); await over(); await ev(p, () => COM.hud.banner('Chapter 2 · Tuesday 5 January', 'Cousin Xan', 'Kingston upon Thames', 1e6)); await check('explore');
      await go(p, 44, 'stealth'); await ev(p, () => { COM.game.ch_.grace = 1e9; }); await over(); await check('stealth');
      await go(p, 30, 'drive'); await over(); await check('drive');
      await go(p, 36, 'hold'); await over(); await check('act');
      await go(p, 11, 'balance'); await ev(p, () => { COM.game.ch_.drift = 0; }); await check('balance');
      await go(p, 5, 'aim'); await check('aim');
      await go(p, 33, 'surf'); await ev(p, () => { const c = COM.game.ch_; c.update = () => 0; c.warn = true; }); await check('surf');
      await finish(p); await p.waitForSelector('#result:not([hidden])'); await check('result');
      await p.context().close();
    }
    assert.ok(!faults.length, faults.join('\n'));
    console.log('layout: words stay at the edges on desktop, phone and tablet OK');
  }

  if (want('safari')) {
    for (const name of ['iPhone 13', 'iPad (gen 7) landscape']) {
      const s = await open({ ...devices[name], deviceScaleFactor: 1 }, { query: '?debug&q=low' });
      await s.tap('#m-solo'); await s.tap('#play'); await playing(s, 0);
      await wait(s, () => COM.sound.c?.state === 'running' && COM.voices.cur);
      await ready(s); await s.tap('#card'); await s.waitForSelector('#talk:not([hidden])');
      await wait(s, () => COM.voices.cur?.l === COM.game.dlg.cur);
      await until(s, 'explore'); await toItem(s); await s.tap('#prompt'); await wait(s, () => COM.game.got === 1);
      await go(s, 17, 'go'); await s.waitForSelector('#touch:not([hidden])');
      // a thumb on the stick
      const p0 = await pos(s);
      await ev(s, () => {
        const z = document.getElementById('stickzone'), fire = (type, x, y) => z.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, isPrimary: true }));
        const y = innerHeight - 150; fire('pointerdown', 80, y); fire('pointermove', 80, y - 50); window.lift = () => fire('pointerup', 80, y - 50);
      });
      await moved(s, p0); await ev(s, () => window.lift());
      assert.deepEqual(await layout(s), []);
      await s.tap('#pause'); await s.tap('#settings2'); await s.selectOption('#o-quality', 'medium');
      await wait(s, () => COM.view.qname === 'medium' && COM.stage.d === COM.game);
      await s.tap('#dlg-settings [data-close]'); await s.tap('#resume'); await screen(s, 'play');
      await go(s, 47, 'debate'); await ev(s, () => COM.game.skipTalk()); await ready(s);
      await s.tap('#choices button >> nth=0'); await wait(s, () => COM.game.ch_.phase === 'reply');
      await s.reload(); await screen(s, 'title'); await wait(s, () => document.getElementById('playlabel').textContent === 'Continue');
      await s.tap('#play'); await playing(s, 47);
      await s.context().close();
    }
    console.log('safari: iPhone and iPad audio, voices, touch, quality switch, choices and resuming OK');
  }

  if (want('live')) {
    const p1 = await open(small), p2 = await open(small);
    await go(p1, 1, 'explore'); await wait(p1, () => COM.link.status === 'live');
    await go(p2, 1, 'explore');
    for (const p of [p1, p2]) { await wait(p, () => COM.link.peers.size >= 1 && COM.stage.peers.size >= 1); await p.waitForSelector('#party:not([hidden])'); }
    const x = await ev(p2, () => (COM.game.me.b.x += 1.5));
    await wait(p1, x => [...COM.link.peers.values()].some(q => Math.abs(q.x - x) < 0.3), x);
    await ev(p2, () => { const g = COM.game; g.use(g.items.find(i => !i.opt)); g.skipTalk(); });
    await wait(p1, () => COM.game.got === 1);
    await ev(p1, () => { COM.game.limit = 50; });
    await p2.click('#aid'); await wait(p1, () => COM.game.limit > 52);
    await wait(p1, () => COM.link.world.resolve > 0);
    await wait(p1, () => [...COM.link.peers.values()].some(q => q.wave !== undefined));
    await go(p2, 17); await wait(p1, () => COM.stage.peers.size === 0 && COM.link.here(17).length === 1);
    await p1.click('#pause'); await p1.click('#follow button'); await playing(p1, 17);
    await wait(p2, () => COM.link.here(17).length >= 1);
    await p2.keyboard.press('Escape'); await screen(p2, 'paused'); await wait(p1, () => COM.link.here(17).length === 0);
    await p2.click('#resume'); await wait(p1, () => COM.link.here(17).length === 1);

    for (const p of [p1, p2]) { await ev(p, () => COM.launchRun()); await playing(p); await wait(p, () => COM.game.link); await ev(p, () => { COM.game.god = true; }); }
    await wait(p1, () => COM.link.peers.size >= 1 && COM.stage.peers.size >= 1);
    await ev(p2, () => { const g = COM.game; g.me.b.place({ ...g.doors.find(d => !d.done).p }); });
    await p2.waitForSelector('#prompt:not([hidden])'); await p2.keyboard.press('KeyE');
    await wait(p1, () => COM.game.got >= 1);
    await p1.keyboard.press('KeyQ'); await wait(p2, () => COM.game.lure);
    await p1.context().close(); await p2.context().close();
    console.log('live: presence, movement, shared finds, help, resolve, follow, pause and rejoin, leaflet round OK');
  }

  if (want('text')) {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    const q = await open({ viewport: { width: 640, height: 360 } }, { query: '?debug', offline: true });
    await wait(q, () => COM.demo);
    await go(q, 30, 'drive'); await q.click('#pause'); await q.click('#settings2');
    await q.selectOption('#o-quality', 'medium'); await wait(q, () => COM.view.qname === 'medium' && COM.stage.d === COM.game && COM.stage.car);
    q.on('console', m => { if (/Texture marked for update/.test(m.text())) errors.push(m.text()); });
    await q.selectOption('#o-quality', 'low'); await wait(q, () => COM.view.qname === 'low' && COM.stage.d === COM.game && COM.stage.car);
    await q.click('#dlg-settings [data-close]'); await q.click('#resume'); await q.waitForTimeout(800);
    await q.context().close();
    console.log('text entry and live quality switching OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => {
      const A = window.__TRAILER__, s0 = await A.scene(30, { to: 'drive', skip: 3, hud: true });
      A.skip(3); A.step(1 / 60); return { dt: A.state().t - s0.t, s: A.state(), cues: A.cues().map(c => c.n) };
    });
    const one = await shoot(), two = await shoot();
    assert.ok(one.dt > 2); assert.deepEqual(one, two); assert.deepEqual(net, []);
    await f.context().close();
    console.log('capture: deterministic and offline OK');
  }
  if (want('render')) {
    for (const q of ['low', 'medium', 'high']) {
      const f = await open({ viewport: { width: 320, height: 180 } }, { query: `?trailer=1&q=${q}` });
      f.on('console', m => { if (/Texture marked for update/.test(m.text())) errors.push(`${q}: ${m.text()}`); });
      await wait(f, () => window.__TRAILER__);
      // coming back to the first scene brings back textures given up in between
      for (const [i, to] of [[41, 'go'], [25, 'go'], [75, 'act'], ...(q === 'high' ? [] : [[41, 'go']])]) {
        const r = await ev(f, async ([i, to]) => {
          const A = window.__TRAILER__, V = A.view, gl = V.r.getContext();
          await A.scene(i, { to, skip: 1, idle: true }); A.step(1 / 60);
          const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
          let sum = 0, sq = 0; for (let k = 0; k < px.length; k += 4) { const l = (px[k] + px[k + 1] + px[k + 2]) / 3; sum += l; sq += l * l; }
          const n = W * H, mean = sum / n;
          let samplers = 0, lit = 0, flat = 0;
          for (const p of V.r.info.programs) {
            let c = 0;
            for (let k = gl.getProgramParameter(p.program, gl.ACTIVE_UNIFORMS) - 1; k >= 0; k--) { const u = gl.getActiveUniform(p.program, k); if ([gl.SAMPLER_2D, gl.SAMPLER_CUBE, gl.SAMPLER_3D, gl.SAMPLER_2D_ARRAY, gl.SAMPLER_2D_SHADOW].includes(u.type)) c += u.size; }
            samplers = Math.max(samplers, c);
          }
          V.world.traverse(o => { if (o.userData.m && o.material.isMeshStandardMaterial && o.material.normalMap) lit++; if (o.material?.isMeshLambertMaterial) flat++; });
          return { mean, spread: Math.sqrt(sq / n - mean * mean), samplers, lit, flat, env: !!V.scene.environment, post: !!V.post };
        }, [i, to]);
        const at = `${q} scene ${i}: ${JSON.stringify(r)}`;
        assert.ok(r.mean > 4 && r.mean < 235 && r.spread > 4, at);
        assert.ok(r.samplers <= 16 && r.lit > 3 && !r.flat && r.env && r.post, at);
      }
      await f.context().close();
    }
    console.log('render: physically based picture at low, medium and high within WebGL 2 limits OK');
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
