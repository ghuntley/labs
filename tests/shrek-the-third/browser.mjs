// Real keyboard, mouse and multi-touch input, voices, saves, two live profiles, offline play,
// layout on phones, tablets and desktop, WebKit and deterministic capture.
// Needs serve-realtime. ONLY=desk,touch,... picks sections. S3_URL sets the address, S3_SMOKE=1 publishes no scores,
// S3_SHOTS=dir keeps a picture of every layout.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync } from 'node:fs';
import { playwright } from './tools/lib.mjs';

const { chromium, webkit, devices } = playwright();
const url = process.env.S3_URL || 'http://localhost:8766/games/shrek-the-third/';
const only = process.env.ONLY, smoke = !!process.env.S3_SMOKE, Q = '?q=min&nopause=1';
const exe = [process.env.CHROME, '/usr/local/bin/google-chrome', '/usr/bin/chromium'].find(p => p && existsSync(p));
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio', ...(process.env.GL_ARGS?.split(' ') ?? [])] });
const errors = [];
const desk = { viewport: { width: 1280, height: 720 } }, small = { viewport: { width: 800, height: 450 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };
const want = k => !only || only.split(',').includes(k);
const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const wait = (p, fn, arg) => p.waitForFunction(fn, arg);
const ev = (p, fn, arg) => p.evaluate(fn, arg);
const frames = p => ev(p, () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))));
function watch(p, tag = '') {
  p.setDefaultTimeout(+process.env.S3_TIMEOUT || 90000);
  p.on('pageerror', e => errors.push(tag + (e.stack || e.message)));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket|Load failed|cancelled/i.test(m.text())) errors.push(tag + m.text()); });
}
async function open(opts = desk, { offline = false, query = Q } = {}) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage(); watch(p);
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query);
  if (!/trailer|ch=|mode=/.test(query)) { await screen(p, 'title'); await wait(p, () => window.S3); }
  return p;
}
const playing = (p, id) => wait(p, id => window.S3?.screen === 'play' && S3.g?.state === 'play' && !S3.g.loading && (!id || S3.run.id === id), id);
const go = async (p, id, beat = 0) => { await ev(p, ([id, b]) => { S3.play(id, b); }, [id, beat]); await playing(p, id); };
const task = (p, k) => wait(p, k => S3.g.tasks.some(t => t.kind === k), k);
const pos = p => ev(p, () => [...S3.g.player.pos]);
const moved = (p, a, d = 0.8) => wait(p, ([a, d]) => Math.hypot(S3.g.player.pos[0] - a[0], S3.g.player.pos[2] - a[2]) > d, [a, d]);
const toGoal = p => ev(p, () => S3.g.player.place([0, 0, 4, 0]));
const speaking = p => wait(p, () => S3.g.line && S3.audio.state().speaking);
const finish = p => ev(p, () => { const g = S3.g; g.score(500); g.beat = g.chapter.beats.length - 1; g.nextBeat(); });
const tab = (p, name, how = 'click') => p[how](`.tabs button:text-is("${name}")`);
const voiced = p => ev(p, async () => (await import('./audio/packs.js')).PACKS.includes('dinner-theatre'));
const clean = async p => assert.deepEqual(await ev(p, () => [...(S3.g?.errors || []), ...S3.V.faults]), []);

try {
  if (want('desk')) {
    const a = await open();
    const packs = []; a.on('request', r => { const m = /voice\/([\w-]+)\.mp3/.exec(r.url()); if (m) packs.push(m[1]); });
    assert.equal(await ev(a, () => S3.audio.state().on), false, 'no audio before a gesture');
    if (!smoke) { await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close'); }
    await a.click('#settings'); await tab(a, 'Picture'); await a.fill('[data-k=shake]', '0'); await tab(a, 'Sound'); await a.fill('[data-k=voice]', '0.8');
    await a.keyboard.press('Escape'); await screen(a, 'title');
    assert.equal(await ev(a, () => S3.V.settings.shake), 0);
    await wait(a, () => S3.audio.state().playing && S3.audio.state().music === 'title');
    assert.deepEqual(packs, [], 'voices load only with their chapter');
    await a.click('#help'); await a.waitForSelector('.help li'); await a.click('#back');
    await a.click('#credits'); await a.waitForSelector('#panel >> text=Built with Fish Audio'); await a.click('#back');

    // The first chapter speaks.
    await a.click('#play'); await playing(a, 'dinner-theatre');
    if (await voiced(a)) { await speaking(a); assert.ok(packs.includes('dinner-theatre')); assert.ok(!packs.includes('the-ball')); await a.waitForSelector('#sub:not([hidden])');
      assert.ok(await ev(a, () => { const l = { id: 'ride.1', _ch: 'dinner-theatre', t: 0.5 }; S3.audio.mouth(l); return l.track?.aligned && l.track.words.length > 3; }), 'lip sync is aligned'); }
    await clean(a);
    await finish(a); await screen(a, 'results'); assert.ok(+(await a.getAttribute('body', 'data-stars')) >= 1);
    await a.click('#next'); await playing(a, 'royal-duties');
    await a.keyboard.press('Escape'); await screen(a, 'paused');
    if (await ev(a, () => S3.g.chapter.beats.length > 1)) { await a.click('#skipscene'); await wait(a, () => S3.g.beat === 1 && S3.save.b === 1); await a.click('#pause'); await screen(a, 'paused'); }
    await a.click('#quit'); await screen(a, 'title');
    if (!smoke) { await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close'); }
    await a.reload(); await screen(a, 'title');
    assert.match(await a.textContent('#play'), /Continue/); assert.match(await a.textContent('#panel p'), /1 of 25 chapters/);
    assert.equal(await ev(a, () => S3.prefs.voice), 0.8);

    // Controls in the practice meadow.
    await go(a, 'meadow'); await task(a, 'reach');
    let p0 = await pos(a); await a.keyboard.down('KeyW'); await moved(a, p0); await a.keyboard.up('KeyW');
    await a.keyboard.press('Space'); await wait(a, () => !S3.g.player.grounded); await wait(a, () => S3.g.player.grounded);
    const y0 = await ev(a, () => S3.g.cam.yaw);
    await a.mouse.move(600, 300); await a.mouse.down(); await a.mouse.move(700, 300, { steps: 5 }); await a.mouse.up();
    await wait(a, y => Math.abs(S3.g.cam.yaw - y) > 0.1, y0);
    await toGoal(a); await a.waitForSelector('#prompt:not([hidden])'); await a.waitForTimeout(250); await a.keyboard.press('KeyE');
    await a.waitForSelector('#choices button'); await a.waitForTimeout(350); await a.keyboard.press('Digit2');
    await wait(a, () => S3.g.vars.pick === 1 && S3.g.cine && S3.g.line?.t > 0.3);
    await a.keyboard.press('Space'); await wait(a, () => S3.g.line?.id === 'm.2');
    await a.keyboard.down('KeyX'); await wait(a, () => !S3.g.cine); await a.keyboard.up('KeyX');
    await a.waitForSelector('#qte:not([hidden])'); await a.waitForTimeout(300); await a.keyboard.press('Space');
    await wait(a, () => S3.g.beat === 1 && S3.g.play.enemies.length === 1);
    await ev(a, () => { const g = S3.g, f = g.play.enemies[0]; g.player.place([f.pos[0], 0, f.pos[2] - 1.6, 0]); });
    for (let i = 0; i < 40 && await ev(a, () => S3.g.play.enemies.some(f => f.hp === f.maxHp)); i++) { await a.keyboard.press('KeyJ'); await a.waitForTimeout(150); }
    assert.ok(await ev(a, () => !S3.g.play.enemies.some(f => f.hp === f.maxHp)), 'attack lands');
    await ev(a, () => { S3.g.fail('Testing the retry.'); }); await screen(a, 'failed');
    await a.click('#retry'); await wait(a, () => S3.g.state === 'play' && S3.g.play.enemies.length === 1);
    await ev(a, () => { S3.g.auto = true; }); await screen(a, 'results'); await a.click('#quit'); await screen(a, 'title');
    await a.click('#chapters'); assert.equal(await a.locator('#panel [data-ch]').count(), 25);
    await a.click('[data-ch="triplets"]'); await a.click('#panel .list button >> nth=0'); await playing(a, 'triplets'); await clean(a);
    await a.context().close();
    console.log('desktop: settings, music, voices, results, leaderboard, resume, movement, look, choice, skip, prompt, brawl, retry, chapters OK');
  }

  if (want('touch')) {
    const m = await open(phone, { offline: true });
    const cdp = await m.context().newCDPSession(m);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const mid = async (sel, id = 1) => { const b = await m.locator(sel).boundingBox(); assert.ok(b.width >= 43 && b.height >= 43, sel); return [b.x + b.width / 2, b.y + b.height / 2, id]; };
    const tap = async sel => { await touch('touchStart', await mid(sel)); await touch('touchEnd'); };
    await m.tap('#chapters'); await screen(m, 'chapters');
    await touch('touchStart', [195, 700]); for (let y = 690; y > 250; y -= 20) await touch('touchMove', [195, y]); await touch('touchEnd');
    await wait(m, () => document.getElementById('menu').scrollTop > 50);
    await m.waitForTimeout(1200); await ev(m, () => { document.getElementById('menu').scrollTop = 0; }); await m.waitForTimeout(200); await m.tap('#back'); await screen(m, 'title');

    await go(m, 'meadow'); await task(m, 'reach'); await m.waitForSelector('[data-act=jump]');
    // steer and jump at once
    const p0 = await pos(m), jump = await mid('[data-act=jump]', 1);
    await touch('touchStart', [90, 700]); await touch('touchMove', [90, 680]); await touch('touchMove', [90, 655]);
    await moved(m, p0, 0.5);
    await touch('touchStart', [90, 655], jump); await wait(m, () => !S3.g.player.grounded && S3.g.input.my > 0.3);
    await touch('touchEnd'); await wait(m, () => S3.g.input.my === 0 && !S3.dev.held.size);
    await touch('touchStart', [90, 700]); await touch('touchMove', [120, 660]); await touch('touchCancel');
    await wait(m, () => !S3.dev.stick[0] && !document.getElementById('stick').classList.contains('on'));
    assert.equal(await ev(m, () => visualViewport.scale), 1);
    const y0 = await ev(m, () => S3.g.cam.yaw);
    await touch('touchStart', [320, 400]); for (let x = 310; x > 220; x -= 15) await touch('touchMove', [x, 400]); await touch('touchEnd');
    await wait(m, y => Math.abs(S3.g.cam.yaw - y) > 0.2, y0);
    await toGoal(m); await m.waitForSelector('[data-act=use]'); await m.waitForTimeout(250);
    // Lifting the finger that opened the choices must not answer them.
    await touch('touchStart', await mid('[data-act=use]')); await m.waitForSelector('#choices button'); await wait(m, () => S3.g.ui.choices?.t > 0.4); await touch('touchEnd');
    await m.waitForTimeout(350); assert.ok(await ev(m, () => !!S3.g.ui.choices && S3.g.vars.pick === undefined), 'choices survive the tap that opened them'); await m.tap('#choices button >> nth=0');
    await wait(m, () => S3.g.cine && S3.g.line?.t > 0.3);
    await touch('touchStart', [200, 400]); await touch('touchEnd'); await wait(m, () => S3.g.line?.id === 'm.2');
    await touch('touchStart', await mid('#skip')); await wait(m, () => !S3.g.cine); await touch('touchEnd');
    await m.waitForSelector('#qte:not([hidden])'); await m.waitForTimeout(300); await tap('#qte');
    await wait(m, () => S3.g.beat === 1 && S3.g.play.enemies.length === 1);
    await m.waitForSelector('[data-act=attack]'); await tap('[data-act=attack]'); await wait(m, () => S3.g.player.act);
    await m.tap('#pause'); await screen(m, 'paused');
    await m.tap('#psettings'); await tab(m, 'Controls', 'tap'); await m.tap('[data-k=invert]'); assert.equal(await ev(m, () => S3.prefs.invert), true);
    await m.tap('#back'); await m.tap('#resume'); await screen(m, 'play');
    await m.setViewportSize({ width: 844, height: 390 }); await frames(m);
    for (const id of ['[data-act=attack]', '[data-act=jump]', '#pause']) {
      const [x, y] = await mid(id);
      assert.ok(await ev(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`);
    }
    await m.tap('#pause'); await m.tap('#quit'); await screen(m, 'title');
    await m.tap('#together'); await m.tap('#rush'); await playing(m, 'rush-v1');
    await wait(m, () => S3.run.s.w.ph === 2 && S3.link.status === 'off');
    await m.context().close();
    console.log('touch: scrolling, steer+jump, cancel, look, use, choice, skip, prompt, brawl, settings, landscape, offline rush OK');
  }

  if (want('layout')) {
    const shots = process.env.S3_SHOTS, faults = new Set(); if (shots) mkdirSync(shots, { recursive: true });
    const audit = () => {
      const W = innerWidth, H = innerHeight, out = [];
      const seen = e => e && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && +getComputedStyle(e).opacity > 0.05;
      const box = e => e.getBoundingClientRect(), name = e => e.id || e.dataset.act || e.className || e.parentElement.id;
      const hit = (a, b, m = 3) => a.left < b.right - m && b.left < a.right - m && a.top < b.bottom - m && b.top < a.bottom - m;
      const core = { left: W * 0.38, right: W * 0.62, top: H * 0.38, bottom: H * 0.62 };
      const parts = [...document.querySelectorAll('#hud .stack > *, #keys, #choices, #pads button')].filter(e => seen(e) && box(e).width > 0 && box(e).height > 0);
      parts.forEach((e, i) => {
        const r = box(e);
        if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) out.push(`${name(e)} off screen`);
        if (e.id !== 'choices' && hit(r, core, 0)) out.push(`${name(e)} in the middle`);
        for (const f of parts.slice(i + 1)) if (e.parentElement !== f.parentElement && hit(r, box(f))) out.push(`${name(e)} over ${name(f)}`);
      });
      for (const b of document.querySelectorAll('#hud button, #touch button')) {
        if (!seen(b)) continue; const r = box(b);
        if (!b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))) out.push(`${name(b)} covered`);
      }
      return out;
    };
    const LONG = 'I crossed an entire ocean, survived a shipwreck and listened to a wizard explain his feelings, all so that you could wear a hat made of gold.';
    const stage = kind => {
      const g = S3.g, p = g.player; g.clearBeat(); g.hero('shrek', [0, 0, 0, 0], { kit: kind === 'brawl' ? 'ogre' : 'explore' }); void p;
      const say = () => g.say({ who: 'donkey', text: window.LONG, dur: 1e4 });
      if (kind === 'walk') { g.objective('Find someone who knows where Arthur is hiding', 'c'); g.counter('Clues', 1, 3); g.hint('Hold {sprint} to run faster', 1e4); g.banner('Worcestershire Academy', 'Chapter 8', 1e4); say(); }
      if (kind === 'use') { g.use(null, 'Open the treasure chest', { text: 'Search the camp' }); say(); }
      if (kind === 'cine') g.scene(say);
      if (kind === 'choose') g.choose(['Tell him the whole truth about the crown', 'Change the subject to waffles', 'Say nothing at all'], { prompt: 'What do you say?' });
      if (kind === 'qte') g.qte({ kind: 'hold', label: 'Hold the door', window: 1e4 });
      if (kind === 'brawl') { g.brawl({ text: 'Defeat Captain Hook', foes: [{ type: 'boss_hook', at: 'c', passive: true }] }); g.countdown(3000, () => {}, 'Time'); say(); }
      if (kind === 'rhythm') g.game('rhythm', { text: 'Hype up the crowd', beats: 400, lanes: 2 });
      if (kind === 'balance') { g.game('balance', { text: 'Keep your balance', dur: 1e4 }); say(); }
      if (kind === 'mash') g.game('mash', { text: 'Break the wall', count: 1e4 });
    };
    for (const [touchy, sizes] of [[false, [[1280, 720], [1920, 1080], [1024, 640]]], [true, [[390, 844], [844, 390], [360, 640], [667, 375], [820, 1180], [1180, 820]]]]) {
      const p = await open(touchy ? phone : desk, { offline: true, query: Q + '&ch=meadow' }); await playing(p, 'meadow');
      await ev(p, ([L, draw]) => { window.LONG = L; if (!draw) S3.V.R.render = () => {}; }, [LONG, !!shots]);
      for (const kind of ['walk', 'use', 'cine', 'choose', 'qte', 'brawl', 'rhythm', 'balance', 'mash']) {
        await ev(p, stage, kind); await p.waitForTimeout(400);
        for (const [width, height] of sizes) {
          await p.setViewportSize({ width, height }); await frames(p); await p.waitForTimeout(shots ? 600 : 350); await frames(p);
          for (const f of await ev(p, audit)) faults.add(`${width}x${height} ${kind}: ${f}`);
          if (shots) await p.screenshot({ path: `${shots}/${width}x${height}-${kind}.png` });
        }
      }
      await clean(p); await p.context().close();
    }
    assert.deepEqual([...faults], []);
    console.log('layout: edges only and reachable controls on phone, tablet and desktop OK');
  }

  if (want('live')) {
    const p1 = await open(small), p2 = await open(small);
    await go(p1, 'frog-king'); await wait(p1, () => S3.link.status === 'live');
    await go(p2, 'frog-king');
    for (const p of [p1, p2]) { await wait(p, () => S3.run.s.peers.size >= 1); await p.waitForSelector('#crew li'); }
    // Leave any opening cutscene so the two can see each other.
    for (const p of [p1, p2]) await ev(p, () => { const g = S3.g; g.clearBeat(); g.hero('shrek', 'start'); });
    for (const p of [p1, p2]) await wait(p, () => S3.g.remotes.size >= 1 && [...S3.g.remotes.values()].every(a => S3.V.figure(a)));
    const x = await ev(p2, () => { const a = S3.g.player; a.mode = 'fixed'; a.place([a.pos[0] + 3, a.pos[1], a.pos[2]]); return a.pos[0]; });
    await wait(p1, x => [...S3.g.remotes.values()].some(a => Math.abs(a.pos[0] - x) < 0.5), x);
    await p2.click('#emote'); await p1.waitForSelector('#feed li:text("Over here!")');
    await ev(p2, () => { S3.g.score(100, 'game'); }); await wait(p1, () => S3.run.s.cheer > 0);
    const seat = await ev(p1, () => S3.run.s.seat);
    await p1.keyboard.press('Escape'); await screen(p1, 'paused'); await wait(p2, s => !S3.run.s.peers.has(s), seat);
    await p1.click('#resume'); await wait(p2, () => S3.run.s.peers.size >= 1);
    await go(p2, 'farewell'); await wait(p1, () => [...S3.run.s.peers.values()].some(q => q.s && Math.floor(q.s.k / 32) === 5));
    await p1.click('#pause'); await p1.click('[data-join="5"]'); await playing(p1, 'farewell');

    for (const p of [p1, p2]) await ev(p, () => { S3.arena('brawl'); });
    for (const p of [p1, p2]) await wait(p, () => S3.run.s.live && S3.run.s.w.ph === 1 && S3.g.remotes.size >= 1 && S3.run.s.foes.some(Boolean));
    assert.equal(await ev(p1, () => S3.run.s.w.r), await ev(p2, () => S3.run.s.w.r));
    const i = await ev(p2, () => { const s = S3.run.s, f = s.foes.find(Boolean); S3.g.play.damage(f, f.maxHp * 0.5, S3.g.player, {}); return f.ix; });
    await wait(p1, i => S3.run.s.w.foes[i] < 1000 && (!S3.run.s.foes[i] || S3.run.s.foes[i].hp < S3.run.s.foes[i].maxHp), i);

    for (const p of [p1, p2]) await ev(p, () => { S3.arena('rush'); });
    for (const p of [p1, p2]) await wait(p, () => S3.run.s.live && S3.run.s.w.ph === 2 && S3.run.s.items.some(Boolean));
    await ev(p2, () => { const it = S3.run.s.items.find(Boolean); S3.g.player.place([it.pos[0], it.pos[1] - 0.9, it.pos[2]]); });
    await wait(p2, () => S3.run.s.score > 0); const s2 = await ev(p2, () => S3.run.s.seat);
    await wait(p1, s => S3.run.s.w.seats[s]?.s > 0, s2);
    await clean(p1); await clean(p2);
    await p1.context().close(); await p2.context().close();
    console.log('live: presence, movement, emotes, spirit, pause, rejoin, following a friend, shared brawl and rush OK');
  }

  if (want('text')) {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    const q = await open({ viewport: { width: 640, height: 360 } }, { query: '?nopause=1', offline: true });
    await q.click('#settings'); await tab(q, 'Picture'); await q.selectOption('[data-k=tier]', 'low'); await q.click('#back');
    await go(q, 'meadow'); await q.waitForTimeout(800); await clean(q);
    await q.context().close();
    console.log('text entry and live quality switching OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.capture?.ready);
    const shoot = () => f.evaluate(async () => {
      const C = window.capture; await C.load('meadow', { seed: 4 }); await C.seek(3); await C.step(1 / 60, 5);
      return { t: C.t.toFixed(3), pos: C.g.player.pos.map(v => v.toFixed(3)), log: C.log.map(e => e.type + (e.name || '')), music: !!C.locate('music', 'title') };
    });
    const one = await shoot(), two = await shoot();
    assert.ok(one.log.length && one.music); assert.deepEqual(one, two); assert.deepEqual(net, []);
    await f.context().close();
    console.log('capture: deterministic and offline OK');
  }

  // Safari's engine on an iPhone and an iPad, when Playwright's WebKit is installed.
  if (want('webkit') && (only || (!smoke && existsSync(webkit.executablePath())))) {
    const wk = await webkit.launch();
    try {
      for (const [name, q] of [['iPhone 14', process.env.S3_WQ || 'low'], ['iPad (gen 7) landscape', 'min']]) {
        const ctx = await wk.newContext({ ...devices[name], deviceScaleFactor: 1 }), w = await ctx.newPage(); watch(w, 'webkit: ');
        await w.goto(url + `?q=${q}&nopause=1`); await screen(w, 'title'); await wait(w, () => window.S3);
        assert.equal(await ev(w, () => S3.dev.device), 'touch');
        await w.tap('#settings'); await tab(w, 'Controls', 'tap'); await w.tap('[data-k=invert]'); await w.tap('[data-k=invert]'); await w.tap('#back');
        await w.tap('#play'); await playing(w, 'dinner-theatre'); await wait(w, () => S3.link.status === 'live');
        // Recorded sound decodes here; whether it may sound depends on the host.
        assert.ok(await ev(w, async () => {
          const C = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 44100, 44100), dec = b => new Promise((r, j) => C.decodeAudioData(b, r, j));
          const fx = S3.audio.locate('sfx', 'coin'), mu = S3.audio.locate('music', 'pep');
          const id = Object.keys(S3.g.lines)[0], v = S3.audio.locate('voice', id, 'dinner-theatre');
          let ok = (await dec(await (await fetch(fx.url)).arrayBuffer())).duration > 1 && (await dec(await (await fetch(mu.url)).arrayBuffer())).duration > mu.dur;
          if (v) ok &&= (await dec((await (await fetch(v.url)).arrayBuffer()).slice(v.offset, v.offset + v.bytes))).duration > 0.2;
          return ok;
        }), 'audio decodes in WebKit');
        await clean(w); await finish(w); await screen(w, 'results'); await w.tap('#quit'); await screen(w, 'title');
        // WebKit's driver has no multi-touch, so fingers are sent as pointer events.
        const drag = (sel, dx, dy, hold) => ev(w, ([sel, dx, dy, hold]) => {
          const e = document.querySelector(sel), r = e.getBoundingClientRect(), x = r.left + Math.min(90, r.width / 2), y = r.top + r.height / 2, id = 40 + sel.length;
          const fire = (type, a, b) => e.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: true, clientX: x + a, clientY: y + b, bubbles: true, cancelable: true }));
          fire('pointerdown', 0, 0); for (let i = 1; i <= 5; i++) fire('pointermove', dx * i / 5, dy * i / 5);
          if (hold) (window.lift ||= []).push(() => fire('pointerup', dx, dy)); else fire('pointerup', dx, dy);
        }, [sel, dx, dy, hold]);
        const lift = () => ev(w, () => { (window.lift || []).forEach(f => f()); window.lift = []; });
        await go(w, 'meadow'); await task(w, 'reach'); await w.waitForSelector('[data-act=jump]');
        const p0 = await pos(w); await drag('#stickzone', 0, -45, true); await moved(w, p0, 0.5);
        await drag('[data-act=jump]', 0, 0); await wait(w, () => !S3.g.player.grounded); await lift();
        const y0 = await ev(w, () => S3.g.cam.yaw); await drag('#lookzone', -80, 0); await wait(w, y => Math.abs(S3.g.cam.yaw - y) > 0.2, y0);
        await toGoal(w); await w.waitForSelector('[data-act=use]'); await w.waitForTimeout(300); await drag('[data-act=use]', 0, 0);
        await w.waitForSelector('#choices button'); await w.waitForTimeout(400); await w.tap('#choices button >> nth=0');
        await wait(w, () => S3.g.cine && S3.g.line?.t > 0.3); await drag('#lookzone', 0, 0); await wait(w, () => S3.g.line?.id === 'm.2');
        await w.tap('#pause'); await screen(w, 'paused'); await w.tap('#quit'); await screen(w, 'title');
        await w.reload(); await screen(w, 'title'); assert.match(await w.textContent('#play'), /Continue/);
        await ctx.close();
        console.log(`webkit ${name}: settings, live, audio, touch, dialogue, saves OK`);
      }
    } finally { await wk.close(); }
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
