// Real keyboard, mouse and multi-touch input, voices, two live profiles, saves,
// leaderboard, offline play and deterministic capture.
// Needs serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium, webkit, devices } = createRequire(import.meta.url)('playwright-core');
const url = process.env.S5_URL ?? 'http://localhost:8766/games/slaughterhouse-five/';
const only = process.env.ONLY, live = !!process.env.S5_SMOKE; // smoke runs publish no scores
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.env.GL_ARGS?.split(' ') ?? [])] });
const errors = [];
const desk = { viewport: { width: 1280, height: 720 } }, small = { viewport: { width: 800, height: 450 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };

const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const wait = (p, fn, arg) => p.waitForFunction(fn, arg);
const ev = (p, fn, arg) => p.evaluate(fn, arg);
const want = k => !only || only.split(',').includes(k);
async function open(opts = desk, { offline = false, query = '?debug&q=min', on = browser } = {}) {
  const ctx = await on.newContext(opts), p = await ctx.newPage();
  p.setDefaultTimeout(60000);
  p.on('pageerror', e => errors.push(e.stack || e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.addInitScript(`window.holdBeat = ${HOLD}`);
  await p.goto(url + query);
  if (!query.includes('trailer')) { await screen(p, 'title'); await wait(p, () => window.S5); }
  return p;
}
const playing = (p, id) => wait(p, id => S5.screen === 'play' && S5.game && (!id || S5.game.mo.id === id) && !S5.trans, id);
const go = async (p, id) => { await ev(p, id => { S5.launch(S5.MOMENTS.findIndex(m => m.id === id)); }, id); await playing(p, id); };
// Hold a beat on the line so a slow test frame cannot miss it.
const HOLD = () => { const a = S5.game.act; if (!a?.hit || a.held) return; a.held = true; const t = a.tick.bind(a); a.tick = (dt, i) => { if (!a.i) a.next = a.t; t(dt, i); }; };
const hush = p => ev(p, () => { const g = S5.game; for (let i = 0; i < 200 && (g.line || g.block); i++) { if (g.line) g.endLine(); else g.update(0.1, { skip: true }); } holdBeat(); });
// Advance the script until a task of this kind, a choice or the end.
const skipTo = (p, v) => ev(p, v => {
  const g = S5.game;
  for (let i = 0; i < 400 && g.phase === 'play'; i++) {
    if (g.line) g.endLine(); else if (g.block) g.update(0.1, { skip: true });
    else if (g.choice) { if (v === 'choose') break; g.choose(0); } else if (g.task) { if (g.task.v === v) break; g.skipTask(); } else g.update(0.1);
  }
  g.events.splice(0, g.events.length, ...g.events.filter(e => !['line', 'lineEnd', 'taskDone', 'award'].includes(e.type)));
  holdBeat();
}, v);
const near = async p => { await ev(p, () => { const g = S5.game, s = g.task.spots[0]; g.me.x = s.ax; g.me.z = s.az + 0.6; }); await wait(p, () => S5.game.target === S5.game.task.spots[0]); };
const pos = p => ev(p, () => [S5.game.me.x, S5.game.me.z]);
const moved = (p, a, d = 0.8) => wait(p, ([a, d]) => Math.hypot(S5.game.me.x - a[0], S5.game.me.z - a[1]) > d, [a, d]);

try {
  if (want('desk')) {
    const a = await open();
    assert.equal(await ev(a, () => !!S5.sound.c), false, 'no audio before a gesture');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close'); }
    await a.click('#settings'); await a.fill('#o-shake', '0'); await a.fill('#o-voice', '0.5'); await a.keyboard.press('Escape'); await wait(a, () => !document.querySelector('dialog[open]'));
    await a.click('#m-solo'); await a.click('#play'); await playing(a, 'study');
    assert.equal(await a.textContent('#net'), 'Solo'); assert.equal(await ev(a, () => S5.view.opts.shake), 0);
    await wait(a, () => S5.sound.c?.state === 'running' && S5.sound.cur && S5.sound.speaking?.b);
    assert.ok(await ev(a, () => S5.sound.voice.gain.value > 0.5 && S5.sound.voice.gain.value < 1), 'voice volume applies');
    await a.waitForSelector('#sub:not([hidden])');
    const first = await ev(a, () => S5.game.line.text);
    await wait(a, () => S5.game.line.t > 0.3); await a.keyboard.press('Space'); await wait(a, t => S5.game.line?.text !== t, first);
    await wait(a, () => S5.sound.speaking?.b);
    await a.keyboard.press('Escape'); await screen(a, 'paused');
    const frozen = await ev(a, () => S5.game.t); await a.waitForTimeout(300); assert.equal(await ev(a, () => S5.game.t), frozen);
    assert.ok(await ev(a, () => !S5.sound.speaking && S5.sound.held), 'the voice pauses');
    await a.click('#log'); await a.waitForSelector('#logbody p'); await a.click('#dlg-log [data-close]');
    await a.keyboard.press('Escape'); await screen(a, 'play'); await wait(a, () => S5.sound.speaking?.b);

    await hush(a); await wait(a, () => S5.game.canMove);
    const p0 = await pos(a); await a.keyboard.down('KeyW'); await moved(a, p0, 0.4); await a.keyboard.up('KeyW');
    const y0 = await ev(a, () => S5.view.yaw);
    await a.mouse.move(600, 300); await a.mouse.down(); await a.mouse.move(700, 300, { steps: 5 }); await a.mouse.up();
    await wait(a, y => Math.abs(S5.view.yaw - y) > 0.2, y0);
    await a.keyboard.down('KeyQ'); await wait(a, () => S5.game.sight); await a.keyboard.up('KeyQ');
    await near(a); await a.waitForSelector('#prompt:not([hidden])');
    await a.keyboard.press('KeyE'); await wait(a, () => S5.game.line);
    await hush(a); await a.waitForSelector('#act .ring');
    await a.keyboard.press('Space'); await wait(a, () => S5.game.act.i === 1 && S5.game.stats.perfect === 1);
    await skipTo(a, 'end'); await a.waitForSelector('#unstuck:not([hidden])');
    await a.keyboard.down('Space'); await wait(a, () => S5.game.phase === 'leaving'); await a.keyboard.up('Space');
    await playing(a, 'return');

    await skipTo(a, 'choose'); await a.waitForSelector('#choices button'); await a.keyboard.press('Digit2'); await wait(a, () => !S5.game.choice && S5.game.line);
    // leaving mid-moment and coming back resumes on the same line
    const mark = await ev(a, () => { S5.game.autoAdvance = false; return S5.game.line.text; });
    await a.reload(); await screen(a, 'title'); await wait(a, () => window.S5);
    assert.equal(await a.textContent('#playlabel'), 'Continue');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close'); }
    await ev(a, () => { S5.prefs.auto = false; });
    await a.click('#play'); await playing(a, 'return'); assert.equal(await ev(a, () => S5.game.line.text), mark);
    await ev(a, () => { S5.prefs.auto = true; });
    await a.click('#pause'); await a.click('#tochapters'); await screen(a, 'select');
    assert.equal(await a.locator('#chaplist li').count(), 10);
    await a.click('[data-ch="3"]'); await a.click('[data-m=drive]'); await playing(a, 'drive');
    await skipTo(a, 'drive'); await a.keyboard.down('KeyW'); await wait(a, () => S5.game.me.speed > 3); await a.keyboard.up('KeyW');
    await a.click('#pause'); await a.click('#skiptask'); await wait(a, () => S5.game.task?.v !== 'drive');

    await go(a, 'listen'); await skipTo(a, 'gather'); await a.click('#field button >> nth=0'); await wait(a, () => S5.game.task.got === 1);
    await go(a, 'visit'); await skipTo(a, 'end'); await a.click('#choices.list button >> nth=0'); await wait(a, () => S5.game.stats.details === 1);

    // a whole chapter, for the leaderboard
    await go(a, 'airfield');
    for (const id of ['airfield', 'flight', 'crash', 'sled', 'lost', 'cook', 'syrup']) { await playing(a, id); await skipTo(a, 'end'); await ev(a, () => S5.game.leave()); }
    await a.waitForSelector('#result:not([hidden])'); assert.equal(await a.textContent('#rkicker'), 'Chapter 7 complete');
    await a.click('#rgo'); await playing(a, 'campbell');
    await go(a, 'spring'); await skipTo(a, 'end'); await ev(a, () => S5.game.leave()); await a.click('#rgo'); await screen(a, 'ending');
    await a.click('#ehome'); await screen(a, 'title');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close'); }
    await a.reload(); await screen(a, 'title');
    assert.match(await a.textContent('#record'), /9\/144 moments/); assert.equal(await a.textContent('#playlabel'), 'Continue');

    await a.click('#coop'); await playing(a);
    await wait(a, () => S5.game.coop && S5.view.ghosts.size === 2);
    await ev(a, () => { const f = S5.game.frags.find(f => !f.got); S5.game.me.x = f.x; S5.game.me.z = f.z; }); await wait(a, () => S5.game.score > 0);
    await ev(a, () => { const g = S5.game; g.w.page = 5; g.clock = g.w.end; }); await a.waitForSelector('#result:not([hidden])');
    await a.click('#rgo'); await wait(a, () => S5.screen === 'play' && S5.game.w.page === 1 && document.getElementById('result').hidden);
    await a.context().close();
    console.log('desktop: voices, settings, pause, log, movement, look, sight, rhythm, unstuck, choice, chapters, driving, details, chapter end, ending, saves, co-op OK');
  }

  if (want('touch')) {
    const m = await open(phone, { offline: true });
    const cdp = await m.context().newCDPSession(m);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const mid = async (sel, id = 1) => { const b = await m.locator(sel).boundingBox(); assert.ok(b.width >= 44 && b.height >= 44, sel); return [b.x + b.width / 2, b.y + b.height / 2, id]; };
    await m.tap('#help'); await m.waitForSelector('#dlg-help[open]');
    await touch('touchStart', [195, 650]); for (let y = 640; y > 250; y -= 20) await touch('touchMove', [195, y]); await touch('touchEnd');
    await wait(m, () => document.querySelector('#dlg-help .scroll').scrollTop > 50);
    await m.tap('#dlg-help [data-close]');
    await m.tap('#play'); await playing(m, 'study');
    await wait(m, () => document.getElementById('net').textContent === 'Offline');
    assert.ok(await m.isHidden('#touch'));
    const first = await ev(m, () => S5.game.line.text); await wait(m, () => S5.game.line.t > 0.3);
    await m.tap('#next'); await wait(m, t => S5.game.line?.text !== t, first);
    await skipTo(m, 'beat'); await m.waitForSelector('[data-act=act]');
    await touch('touchStart', await mid('[data-act=act]')); await touch('touchEnd'); await wait(m, () => S5.game.act.i === 1);

    await go(m, 'road'); await skipTo(m, 'dodge'); await m.waitForSelector('#touch:not([hidden])');
    const act = await mid('[data-act=act]', 1), sight = await mid('[data-act=sight]', 2);
    await touch('touchStart', [80, 700]); await touch('touchMove', [90, 680]); await touch('touchMove', [100, 650]);
    await touch('touchStart', [100, 650], sight);
    await wait(m, () => S5.game.me.speed > 1 && S5.game.sight);
    await touch('touchStart', [100, 650], sight, act); await wait(m, () => S5.game.me.cool > 0);
    await touch('touchEnd'); await wait(m, () => S5.input.touch.x === 0 && !S5.input.held.size);
    await touch('touchStart', [80, 700]); await touch('touchMove', [110, 650]); await touch('touchCancel');
    await wait(m, () => S5.input.touch.x === 0 && !document.getElementById('stick').classList.contains('on'));
    assert.equal(await ev(m, () => visualViewport.scale), 1);

    await go(m, 'exchange'); await hush(m); await m.waitForSelector('#touch:not([hidden])');
    const y0 = await ev(m, () => S5.view.yaw);
    await touch('touchStart', [320, 450]); for (let x = 310; x > 220; x -= 15) await touch('touchMove', [x, 450]); await touch('touchEnd');
    await wait(m, y => Math.abs(S5.view.yaw - y) > 0.2, y0);
    await skipTo(m, 'end'); await m.waitForSelector('#unstuck:not([hidden])');
    await touch('touchStart', await mid('#unstuck')); await wait(m, () => S5.game.phase === 'leaving' || S5.game.mo.id !== 'exchange'); await touch('touchEnd');
    await playing(m, 'newsroom'); await hush(m); await near(m); await m.tap('#prompt'); await wait(m, () => !S5.game.task);
    await skipTo(m, 'choose'); await m.tap('#choices button >> nth=0'); await wait(m, () => !S5.game.choice);

    await m.tap('#pause svg'); await screen(m, 'paused');
    await m.tap('#settings2'); await m.tap('#o-captions'); assert.equal(await ev(m, () => S5.prefs.captions), true);
    await m.tap('#dlg-settings [data-close]'); await m.tap('#resume'); await screen(m, 'play');
    await hush(m); await m.setViewportSize({ width: 844, height: 390 }); await wait(m, () => S5.view.w === 844);
    await m.waitForSelector('#touch:not([hidden])');
    for (const id of ['[data-act=act]', '[data-act=sight]', '#pause']) {
      const [x, y] = await mid(id);
      assert.ok(await ev(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`);
    }
    await m.tap('#pause'); await m.tap('#quit'); await screen(m, 'title');
    await m.tap('#chapters'); await m.tap('[data-ch="4"]'); await m.tap('[data-m=whyme]'); await playing(m, 'whyme');
    await skipTo(m, 'choose'); await m.tap('#choices button >> nth=0'); await wait(m, () => !S5.game.choice);
    await m.context().close();
    console.log('touch: scrolling, dialogue, rhythm, move+sight+dodge, cancel, look, hold to come unstuck, prompt, choice, settings, landscape, chapters, offline OK');
  }

  if (want('layout')) {
    // Text belongs at the edges on every kind of screen.
    const sizes = [['desktop', 1280, 720], ['phone', 390, 844, 1], ['small phone', 360, 640, 1], ['phone sideways', 844, 390, 1], ['tablet', 820, 1180, 1], ['tablet sideways', 1180, 820, 1]];
    const shots = process.env.SHOTS;
    { // every title button can be reached, also in short windows
      const p = await open(desk, { offline: true });
      for (const [width, height] of [[960, 540], [1024, 600], [667, 375], [360, 640]]) {
        await p.setViewportSize({ width, height }); await p.waitForTimeout(150);
        const hidden = await ev(p, () => [...document.querySelectorAll('#title button')].filter(e => { e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return r.width && !e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); }).map(e => e.id));
        assert.deepEqual(hidden, [], `title at ${width}x${height}`);
      }
      await p.context().close();
    }
    for (const [name, width, height, t] of sizes) {
      if (process.env.SIZE && !name.includes(process.env.SIZE)) continue;
      const p = await open({ viewport: { width, height }, ...(t ? { hasTouch: true, isMobile: true, deviceScaleFactor: 1 } : {}) }, { offline: true });
      const check = async what => {
        await p.waitForTimeout(350);
        if (shots) await p.screenshot({ path: `${shots}/${name.replace(/ /g, '-')}-${what}.jpg`, quality: 70 });
        const bad = await ev(p, () => {
          const W = innerWidth, H = innerHeight, out = [], boxes = [];
          const seen = e => { for (let n = e; n && n !== document.body; n = n.parentElement) { const s = getComputedStyle(n); if (n.hidden || s.display === 'none' || s.visibility === 'hidden') return false; } return true; };
          const walk = document.createTreeWalker(document.getElementById('hud'), NodeFilter.SHOW_TEXT);
          for (let n; (n = walk.nextNode());) {
            if (!n.textContent.trim() || !seen(n.parentElement) || n.parentElement.closest('#result')) continue;
            const r = document.createRange(); r.selectNodeContents(n);
            for (const b of r.getClientRects()) {
              if (!b.width) continue;
              if (b.right > W * 0.3 && b.left < W * 0.7 && b.bottom > H * 0.36 && b.top < H * 0.6) out.push(`"${n.textContent.slice(0, 30)}" in the middle at ${b.top | 0}`);
              if (b.left < -1 || b.right > W + 1 || b.top < -1 || b.bottom > H + 1) out.push(`"${n.textContent.slice(0, 30)}" off screen`);
            }
          }
          for (const e of document.querySelectorAll('#pads button, #stick, #pause, #prompt, #unstuck, #sub, #choices, #act, #party, #clockbar, #field, #where, #hint')) if (seen(e)) { const b = e.getBoundingClientRect(); if (b.width && b.height) boxes.push([e.id || e.dataset.act, b]); }
          for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
            const [a, A] = boxes[i], [c, B] = boxes[j];
            if (Math.min(A.right, B.right) - Math.max(A.left, B.left) > 4 && Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top) > 4) out.push(`${a} overlaps ${c}`);
          }
          return out;
        });
        if (process.env.LOOSE) { if (bad.length) console.log(name, what, bad.join("; ")); } else assert.deepEqual(bad, [], `${name}: ${what}`);
      };
      await go(p, 'study');
      await ev(p, () => { S5.game.autoAdvance = false; S5.prefs.captions = true; S5.hud.handle(S5.game, { type: 'sfx', k: 'thunder' }); });
      await check('intro');
      await hush(p); await ev(p, () => S5.hud.hint('Go to the amber marker. Tap to interact.')); await check('walk');
      await near(p); await p.waitForSelector('#prompt:not([hidden])'); await check('prompt');
      await skipTo(p, 'beat'); await check('beat');
      await skipTo(p, 'end'); await ev(p, () => { S5.hud.bark = { who: 'n', text: 'When a moment is done with you, let go of it and come unstuck in time.', t: 0, dur: 30 }; }); await check('ready');
      await ev(p, () => { S5.hud.bark = null; });
      await go(p, 'return'); await skipTo(p, 'choose'); await check('choice');
      for (const [id, v, ui] of [['kitchen', 'memory', '.mem'], ['fog', 'clock', '.dial'], ['wire', 'dance', '.sides'], ['putt', 'power', '.meter .zone'], ['listen', 'gather', '#field button'], ['hall', 'sneak', '.state'], ['outline', 'focus', '.meter .pin']]) { await go(p, id); await skipTo(p, v); await p.waitForSelector(ui); await check(v); }
      await go(p, 'woods'); await skipTo(p, 'follow');
      await ev(p, () => { const g = S5.game; S5.hud.bark = { who: 'n', text: 'The longest line a narrator could reasonably be asked to carry in one breath runs on for about this long, give or take a clause, before it finally comes to rest.', t: 0, dur: 30 }; });
      await check('aside'); await ev(p, () => { S5.hud.bark = null; });
      await go(p, 'visit'); await skipTo(p, 'end'); await check('details');
      await ev(p, () => { S5.startCoop(); }); await wait(p, () => S5.game?.coop); await playing(p);
      await ev(p, () => { S5.hud.feed('Someone in 1945 sends you light'); }); await check('coop');
      await ev(p, () => { const g = S5.game; g.w.page = 5; g.clock = g.w.end; }); await p.waitForSelector('#result:not([hidden])');
      const r = await p.locator('#rgo').boundingBox(); assert.ok(r.y + r.height <= height + 1 || await ev(p, () => { const e = document.getElementById('result'); return e.scrollHeight > e.clientHeight; }), `${name}: result reachable`);
      await p.context().close();
    }
    console.log('layout: text stays at the edges and nothing overlaps on desktop, phones and tablets OK');
  }

  if (want('webkit')) {
    // Safari's engine, as an iPhone and an iPad. Skipped where Playwright's WebKit is not installed.
    const wk = await webkit.launch().catch(e => { if (only) throw e; console.log('webkit: not installed, skipped'); });
    if (wk) try {
      const p = await open({ ...devices['iPhone 13'], deviceScaleFactor: 1 }, { on: wk, query: '?debug&q=low' });
      // WebKit has no multi-touch driver, so held and dragged touches are sent as pointer events.
      const ptr = (sel, type, x, y, id = 5) => ev(p, ([sel, type, x, y, id]) => {
        const e = document.querySelector(sel), b = e.getBoundingClientRect();
        e.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: id, pointerType: 'touch', isPrimary: id === 5, clientX: x ?? b.x + b.width / 2, clientY: y ?? b.y + b.height / 2 }));
      }, [sel, type, x, y, id]);
      await p.tap('#settings'); await p.tap('#o-captions'); assert.equal(await ev(p, () => S5.prefs.captions), true); await p.tap('#dlg-settings [data-close]');
      await p.tap('#play'); await playing(p, 'study');
      assert.equal(await ev(p, () => S5.input.device), 'touch');
      await wait(p, () => S5.sound.c);
      if (await ev(p, () => S5.sound.c.state === 'running')) await wait(p, () => S5.sound.speaking?.b);
      const first = await ev(p, () => S5.game.line.text); await wait(p, () => S5.game.line.t > 0.3);
      await p.tap('#next'); await wait(p, t => S5.game.line?.text !== t, first);
      await hush(p); await p.waitForSelector('#touch:not([hidden])');
      const p0 = await pos(p);
      await ptr('#stickzone', 'pointerdown', 80, 560); await ptr('#stickzone', 'pointermove', 90, 510); await moved(p, p0, 0.4); await ptr('#stickzone', 'pointerup', 90, 510);
      await near(p); await p.tap('#prompt'); await wait(p, () => S5.game.line);
      await skipTo(p, 'beat'); await p.waitForSelector('[data-act=act]');
      await ptr('[data-act=act]', 'pointerdown'); await ptr('[data-act=act]', 'pointerup'); await wait(p, () => S5.game.act.i === 1);
      if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/webkit-iphone.jpg`, quality: 80 });
      await skipTo(p, 'end'); await p.waitForSelector('#unstuck:not([hidden])');
      await ptr('#unstuck', 'pointerdown'); await wait(p, () => S5.game.phase === 'leaving'); await ptr('#unstuck', 'pointerup');
      await playing(p, 'return'); await skipTo(p, 'choose'); await p.tap('#choices button >> nth=0'); await wait(p, () => !S5.game.choice);
      if (process.env.SHOTS) { await p.waitForTimeout(1500); await p.screenshot({ path: `${process.env.SHOTS}/webkit-iphone2.jpg`, quality: 80 }); }
      await p.reload(); await screen(p, 'title'); await wait(p, () => window.S5); assert.equal(await p.textContent('#playlabel'), 'Continue');
      await p.tap('#chapters'); await p.tap('[data-ch="4"]'); await p.tap('[data-m=whyme]'); await playing(p, 'whyme');
      await p.tap('#pause'); await screen(p, 'paused'); await p.tap('#quit'); await screen(p, 'title');
      await p.context().close();

      const t = await open({ ...devices['iPad (gen 7) landscape'], deviceScaleFactor: 1 }, { on: wk, offline: true });
      await t.tap('#coop'); await playing(t); await wait(t, () => S5.game.coop && S5.view.ghosts.size === 2);
      await t.waitForSelector('#touch:not([hidden])');
      await ev(t, () => { const f = S5.game.frags.find(f => !f.got); S5.game.me.x = f.x; S5.game.me.z = f.z; }); await wait(t, () => S5.game.score > 0);
      await t.tap('#emote'); await t.waitForSelector('#feed div:has-text("You:")');
      await go(t, 'listen'); await skipTo(t, 'gather'); await t.tap('#field button >> nth=0'); await wait(t, () => S5.game.task.got === 1);
      await go(t, 'kitchen'); await skipTo(t, 'memory'); await wait(t, () => S5.game.task.ui.watch === false);
      await t.tap(`.mem button >> nth=${await ev(t, () => S5.game.act.seq[0])}`); await wait(t, () => S5.game.act.i === 1);
      await t.context().close();
      console.log('webkit: iPhone settings, audio, dialogue, walking, prompt, rhythm, unstuck, choice, resume, chapters; iPad co-op, gather, memory OK');
    } finally { await wk.close(); }
  }

  if (want('live')) {
    const p1 = await open(small), p2 = await open(small);
    await go(p1, 'exchange'); await wait(p1, () => S5.link.status === 'live');
    await go(p2, 'exchange');
    for (const p of [p1, p2]) { await wait(p, () => S5.link.peers.size >= 1 && S5.view.ghosts.size >= 1); await p.waitForSelector('#party:not([hidden])'); }
    await ev(p2, () => { S5.game.me.x = 7; });
    await wait(p1, () => [...S5.link.peers.values()].some(q => Math.abs(q.x - 7) < 0.3));
    await p2.click('#light'); await wait(p1, () => S5.game.revealT > 0);
    await wait(p1, () => S5.link.world.glow > 0 || S5.link.world.windows > 0);
    await p2.keyboard.press('KeyT'); await wait(p1, () => [...S5.link.peers.values()].some(q => q.say));
    await go(p2, 'glacier'); await wait(p2, () => S5.link.status === 'live');
    // Other visitors may share the public room, so wait for this traveller in particular.
    const seat = await ev(p2, () => S5.link.seat), there = await ev(p2, () => S5.game.idx);
    await wait(p1, ([s, i]) => S5.link.peers.get(s)?.at === i, [seat, there]);
    const who = await ev(p1, s => S5.link.peers.get(s).name, seat);
    await p1.click('#pause'); await p1.click(`#follow button:has-text("${who}")`); await playing(p1, 'glacier');
    await wait(p2, () => S5.link.here.length >= 1);
    await p2.keyboard.press('Escape'); await screen(p2, 'paused');
    if (!live) { await wait(p1, () => S5.link.here.length === 0); await p2.click('#resume'); await wait(p1, () => S5.link.here.length === 1); }

    for (const p of [p1, p2]) await ev(p, () => { S5.startCoop(); });
    for (const p of [p1, p2]) await wait(p, () => S5.screen === 'play' && S5.game.remote && !S5.game.stale() && S5.link.here.length >= 1);
    assert.equal(await ev(p1, () => S5.game.round), await ev(p2, () => S5.game.round));
    await wait(p1, () => S5.game.w.ph === 0 && !S5.game.stale());
    await ev(p1, () => { const f = S5.game.frags.find(f => !f.got); S5.game.me.x = f.x; S5.game.me.z = f.z; });
    await wait(p2, () => S5.game.count >= 1); await wait(p1, () => S5.game.mine.s >= 100);
    await p1.context().close(); await p2.context().close();
    console.log('live: presence, movement, light, shared glow, greeting, follow, pause and rejoin, All at Once OK');
  }

  if (want('text')) {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    const q = await open({ viewport: { width: 640, height: 360 } }, { query: '?debug', offline: true });
    await wait(q, () => S5.view.g);
    await q.click('#settings'); await q.selectOption('#o-quality', 'low'); await wait(q, () => S5.view.R.tier === 'low' && S5.view.g);
    await q.click('#dlg-settings [data-close]'); await go(q, 'glacier'); await q.waitForTimeout(800);
    await q.context().close();
    console.log('text entry and live quality switching OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => {
      const A = window.__TRAILER__, s0 = await A.scene('woods', { seed: 4, until: 'follow', hud: true });
      A.skip(3); A.step(1 / 60); return { dt: A.state().t - s0.t, s: A.state(), cues: A.cues().map(c => c.n || c.voice) };
    });
    const one = await shoot(), two = await shoot();
    assert.ok(one.dt > 2); assert.deepEqual(one, two); assert.deepEqual(net, []);
    await f.context().close();
    console.log('capture: deterministic and offline OK');
  }
  assert.deepEqual(errors, []);
} catch (e) {
  console.error(errors);
  for (const c of browser.contexts()) for (const p of c.pages()) console.error(await p.evaluate(() => window.S5 && JSON.stringify({ screen: S5.screen, m: S5.game?.mo?.id, task: S5.game?.task?.v, line: S5.game?.line?.text, phase: S5.game?.phase, target: S5.game?.target?.key || S5.game?.target?.title, net: S5.link.status })).catch(() => ''));
  throw e;
} finally { await browser.close(); }
