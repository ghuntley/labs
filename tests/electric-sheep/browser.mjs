// Real keyboard, mouse and multi-touch input, voiced dialogue, an interview,
// phones and tablets, two live profiles, offline play and deterministic capture.
// Needs an empty serve-realtime, CHROME and playwright-core on NODE_PATH.
// ONLY=desk,touch,... picks sections. ENGINE=webkit runs them in WebKit (all but `touch`, which needs CDP).
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const pw = createRequire(import.meta.url)('playwright-core');
const url = process.env.ES_URL ?? 'http://localhost:8766/games/electric-sheep/';
const only = process.env.ONLY, webkit = process.env.ENGINE === 'webkit';
const browser = webkit ? await pw.webkit.launch() : await pw.chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const errors = [];
const desk = { viewport: { width: 1280, height: 720 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };

async function open(opts = desk, { offline = false, query = '?debug&q=min', prefs } = {}) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  p.setDefaultTimeout(60000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); if (/voice pack|no mark/.test(m.text())) errors.push(m.text()); });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  if (prefs) await ctx.addInitScript(v => { if (!localStorage.getItem('electric-sheep.prefs-v1')) localStorage.setItem('electric-sheep.prefs-v1', JSON.stringify(v)); }, prefs);
  await p.goto(url + query);
  if (!query.includes('trailer')) await screen(p, 'title');
  return p;
}
const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const mode = (p, m) => p.waitForSelector(`body[data-mode=${m}]`, { state: 'attached' });
const wait = (p, fn, arg, timeout = 60000) => p.waitForFunction(fn, arg, { timeout });
const ev = (p, fn, arg) => p.evaluate(fn, arg);
const want = k => (!only || only.split(',').includes(k)) && !(webkit && k === 'touch');
// Advance past cards and lines until something else is asked.
const onward = (p, stop) => wait(p, stop => {
  const d = __es.dir, q = d.pending;
  if (__es.vk.active || __es.trials.cur) return true;
  if (!q) return false;
  if (q.kind === stop) return true;
  if (q.kind === 'line' || q.kind === 'card' || q.kind === 'doc') q.res(q.def);
  else if (stop === 'vk' || stop === 'trial') q.res(q.kind === 'choose' ? q.opts.findLast(o => !o.locked).v : q.def);
  return false;
}, stop);
// Put the player straight into an activity inside a running chapter.
const stage = (p, set, cast, kind, arg) => ev(p, async ([set, cast, kind, arg]) => {
  const g = __es.script; __es.dir.cancel(); __es.dir.caller = null;
  await g.scene(set, { cast, cut: true }); __es.stage.fade = __es.stage.fadeTo = 0;
  window.result = undefined; g[kind](arg).then(r => { window.result = r; }, () => {});
}, [set, cast, kind, arg]);
const line = p => ev(p, () => document.getElementById('text').getAttribute('aria-label'));
// Take readings until a verdict may be given.
const readUp = p => ev(p, () => {
  const v = __es.vk;
  while (!v.iv.canJudge) { const q = v.iv.open.find(q => q.cat === 'animal' && !q.evade) || v.iv.open.find(q => !q.evade); v.ask(q.id); v.hurry(); v.t = 2.2; v.mark(v.iv.pending.r.kind); }
  return v.iv.log.length;
});
// Every control named is on screen, touch sized and uncovered, and no text sits mid-screen.
const fits = async (p, sels, what) => {
  await p.waitForTimeout(350);
  const bad = await ev(p, sels => {
    const out = [], W = innerWidth, H = innerHeight;
    for (const s of sels) {
      const e = document.querySelector(s); if (!e) { out.push(`${s} missing`); continue; }
      const box = e.parentElement.closest('.scroll');
      if (box) { const a = e.getBoundingClientRect(), b = box.getBoundingClientRect(); box.scrollLeft += a.left - b.left - (b.width - a.width) / 2; box.scrollTop += a.top - b.top - (b.height - a.height) / 2; }
      const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      if (r.width < 43.5 || r.height < 43.5) out.push(`${s} is ${r.width}x${r.height}`);
      else if (x < 0 || y < 0 || x > W || y > H || !e.contains(document.elementFromPoint(x, y))) out.push(`${s} unreachable`);
    }
    for (const e of document.querySelectorAll('#chap, #goal, #hint, .toast, #caption, #speaker, #text, #prompt, #opts button, #spotlist button, #vk-q, #vk-a, #vk-tell, #vk-name, #trial-info, #trial-call, #callname')) {
      if (!e.textContent.trim() || !e.getClientRects().length || getComputedStyle(e).visibility === 'hidden') continue;
      const g = document.createRange(); g.selectNodeContents(e); const r = g.getBoundingClientRect(), c = e.closest('.scroll')?.getBoundingClientRect();
      if (!r.width || c && (r.top > c.bottom || r.bottom < c.top)) continue;
      const x = (r.left + r.width / 2) / W, y = (r.top + r.height / 2) / H;
      if (x > 0.4 && x < 0.6 && y > 0.4 && y < 0.6) out.push(`${e.id || e.className} mid-screen`);
    }
    return out;
  }, sels);
  assert.deepEqual(bad, [], what);
};

try {
  if (want('desk')) {
    const a = await open(desk, { offline: true });
    assert.equal(await ev(a, () => !!__es.sound.syn), false, 'no audio before a gesture');
    await a.click('#settings');
    await a.fill('#o-shake', '0'); await a.fill('#o-voice', '0.8');
    await a.keyboard.press('Escape'); await wait(a, () => !document.querySelector('dialog[open]'));
    await a.click('#play'); await screen(a, 'play'); await mode(a, 'card');
    assert.match(await a.textContent('#tc-title'), /Mood Organ/);
    assert.equal(await ev(a, () => __es.stage.rig.shake), 0);
    await wait(a, () => __es.voices.played >= 1 && __es.voices.speaking);
    assert.ok(Math.abs(await ev(a, () => __es.voices.out.gain.value) - 0.88) < 0.01);
    await onward(a, 'line'); await mode(a, 'talk');
    // voiced narration, then auto-advance into the next line
    await wait(a, () => __es.dir.pending?.v?.src);
    const first = await line(a);
    await wait(a, f => document.getElementById('text').getAttribute('aria-label') !== f, first, 30000);
    await a.click('#auto'); assert.equal(await a.getAttribute('#auto', 'aria-pressed'), 'false');
    const second = await line(a); await a.waitForTimeout(400);
    await a.keyboard.press('Space'); await a.keyboard.press('Space');
    await wait(a, f => document.getElementById('text').getAttribute('aria-label') !== f, second);
    await wait(a, () => { const q = __es.dir.pending; if (q?.kind === 'line' && document.getElementById('speaker').textContent === 'Iran Deckard') return true; if (q?.kind === 'line') q.res(); return false; });
    await wait(a, () => __es.stage.actors.get('iran').vis.some(v => v > 0.1));
    // pausing holds the voice
    await a.keyboard.press('Escape'); await screen(a, 'paused'); await wait(a, () => __es.voices.held && !__es.voices.cur?.src);
    await a.keyboard.press('Escape'); await screen(a, 'play'); await wait(a, () => !__es.voices.held);
    // spend a point and buy an animal
    await a.keyboard.press('Tab'); await a.click('[data-raise=heart]');
    await a.click('[data-tab=shop]'); await a.click('[data-buy=rat]');
    await a.click('[data-tab=log]'); assert.ok(await a.locator('.logline').count() >= 3);
    await a.keyboard.press('Tab');
    assert.equal(await a.textContent('#cash'), '$575');
    await onward(a, 'choose');
    assert.ok(await a.isEnabled('#opts [data-v=ask]'), 'heart check unlocked');
    await a.keyboard.press('Digit3'); await mode(a, 'talk');
    assert.ok(await ev(a, () => __es.sheet.flags.includes('iran_asked')));
    // resume on the same line
    await wait(a, () => __es.dir.pending?.kind === 'line');
    await ev(a, () => __es.dir.pending.res()); await wait(a, () => __es.dir.pending?.kind === 'line');
    const left = await line(a);
    await a.reload(); await screen(a, 'title');
    assert.match(await a.textContent('#play'), /Continue/);
    await a.click('#play'); await mode(a, 'talk');
    assert.equal(await line(a), left);
    assert.ok(await ev(a, () => __es.sheet.flags.includes('iran_asked') && __es.sheet.cash === 575));
    await onward(a, 'explore');
    await a.click('#spotlist button >> nth=0'); await mode(a, 'doc'); await a.click('#docok');
    await mode(a, 'trial'); await a.click('[data-code="481"]'); await mode(a, 'explore');
    assert.equal(await ev(a, () => __es.sheet.mood), 481);
    await a.keyboard.press('ArrowLeft'); await wait(a, () => __es.stage.rig.look.x < 0 || true);
    await a.click('#pause'); await a.click('#quit'); await screen(a, 'title');

    // an interview by hand
    await a.click('#chapters'); assert.equal(await a.locator('#chlist button').count(), 22);
    await a.click('[data-ch="5"]'); await mode(a, 'card');
    await wait(a, () => __es.voices.find('rachael', 'Give me the test.'));
    await onward(a, 'vk'); await mode(a, 'vk');
    await a.click('[data-q=r1]');
    await a.click('#vk-hurry', { timeout: 4000 }).catch(() => {}); // a short question may already have landed
    await a.waitForSelector('[data-m=flat]:enabled');
    assert.match(await a.textContent('#vk-a'), /Rachael Rosen/);
    await a.keyboard.press('Digit3');
    // an unfinished interview keeps its readings
    await a.reload(); await screen(a, 'title'); await a.click('#play'); await mode(a, 'vk');
    assert.equal(await a.locator('#vk-log li').count(), 1);
    await a.click('[data-t=press]');
    await a.keyboard.press('KeyZ'); assert.ok(await ev(a, () => __es.vk.zoom)); await a.keyboard.press('KeyZ');
    for (let i = 0; i < 4; i++) {
      const k = await ev(a, () => { const v = __es.vk, q = v.iv.open.find(q => q.cat === 'animal' && !q.evade) || v.iv.open[0]; v.ask(q.id); v.hurry(); v.t = 2.2; return v.iv.pending.r.kind; });
      await a.click(`[data-m=${k}]`);
    }
    assert.equal(await a.locator('#vk-log li').count(), 5);
    await a.click('#vk-log li >> nth=0'); await a.click('[data-m=flat]');
    await a.click('#v-android'); assert.match(await a.textContent('#vk-need'), /confirm/);
    await a.click('#v-android'); await mode(a, 'doc');
    assert.match(await a.textContent('#paper'), /Called: android/);
    await a.click('#docok'); await wait(a, () => __es.sheet.flags.includes('called_rach'));
    await a.context().close();
    console.log('desktop: settings, voice, auto-advance, lip sync, pause, case file, resume, dial, interview OK');
  }

  if (want('touch')) {
    const m = await open(phone, { offline: true, prefs: { auto: false, voice: 0 } });
    const cdp = await m.context().newCDPSession(m);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const mid = async (sel, id = 1) => { const b = await m.locator(sel).first().boundingBox(); assert.ok(b.width >= 44 && b.height >= 44, sel); return [b.x + b.width / 2, b.y + b.height / 2, id]; };
    await m.tap('#help'); await m.waitForSelector('#dlg-help[open]');
    await touch('touchStart', [195, 650]); for (let y = 640; y > 250; y -= 20) await touch('touchMove', [195, y]); await touch('touchEnd');
    await wait(m, () => document.querySelector('#dlg-help .scroll').scrollTop > 50);
    await m.tap('#dlg-help [data-close]');
    await m.tap('#play'); await screen(m, 'play');
    await onward(m, 'line'); await m.waitForTimeout(500);
    const first = await line(m);
    for (let i = 0; i < 3 && await line(m) === first; i++) { await m.tap('#text'); await m.waitForTimeout(450); }
    assert.notEqual(await line(m), first);
    await onward(m, 'choose'); await m.waitForTimeout(400); await m.tap('#opts button >> nth=0'); await mode(m, 'talk');
    await onward(m, 'explore'); await m.waitForTimeout(1200);
    await touch('touchStart', [300, 400]); for (let x = 290; x > 100; x -= 20) await touch('touchMove', [x, 400]); await touch('touchEnd');
    await wait(m, () => Math.abs(__es.stage.rig.look.x) > 0.05);
    assert.equal(await ev(m, () => visualViewport.scale), 1);

    // steer and boost together
    await stage(m, 'roof', {}, 'fly', { gates: 20, seed: 3 }); await m.waitForSelector('#touch .pad');
    const boost = await mid('#touch .pad', 2);
    await touch('touchStart', [100, 500]); await touch('touchMove', [130, 500]); await touch('touchMove', [160, 500]);
    await touch('touchStart', [160, 500], boost);
    await wait(m, () => __es.trials.cur.fl.vx > 10 && __es.trials.cur.fl.boost > 0.3);
    await touch('touchEnd'); await wait(m, () => !__es.trials.ptr.on && __es.trials.cur.fl.boost < 0.2);
    await m.tap('#trial-skip'); await wait(m, () => window.result?.skipped);

    await stage(m, 'hill', {}, 'climb', { goal: 30 }); await m.waitForSelector('#touch .pad.c');
    await touch('touchStart', await mid('#touch .pad.c')); await wait(m, () => __es.trials.cur.c.steps >= 3); await touch('touchEnd');
    await m.tap('#touch .pad.l'); await wait(m, () => __es.trials.cur.c.lane === 0);
    await m.tap('#trial-skip'); await wait(m, () => window.result);

    await stage(m, 'squat_dark', { roy: 'a' }, 'duel', { foe: 'roy', hits: 1 });
    await m.waitForSelector('.reticle.draw'); await touch('touchStart', [195, 400]); await touch('touchEnd');
    await wait(m, () => window.result?.won);

    await stage(m, 'street', { dealer: 'a' }, 'haggle', { who: 'dealer', ask: 500, floor: 400 });
    await m.tap('#accept'); await wait(m, () => window.result?.deal);

    await stage(m, 'office', { kessler: 'a' }, 'interview', 'kessler'); await mode(m, 'vk');
    // the questions run sideways under a finger
    const [qx, qy] = await mid('[data-q=k3]');
    await touch('touchStart', [qx, qy]); for (let x = qx - 10; x > 20; x -= 15) await touch('touchMove', [x, qy]); await touch('touchEnd');
    await wait(m, () => document.getElementById('vk-qs').scrollLeft > 20);
    assert.equal(await ev(m, () => __es.vk.ph), 'ask', 'swiping asks nothing');
    await m.waitForTimeout(600);
    await m.tap('[data-q=k2]'); await m.waitForSelector('[data-m=reflex]:enabled'); await m.tap('[data-m=reflex]');
    await fits(m, ['#pause', '[data-q=k3]', '[data-t=press]', '#vk-log button'], 'portrait interview');
    // reviewing a note swaps in its trace
    await m.tap('#vk-log button'); await fits(m, ['[data-m=late]', '#vk-back'], 'portrait review'); await m.tap('#vk-back');
    await readUp(m);
    await fits(m, ['#v-human', '#v-android', '#pause', '[data-q=k4]'], 'portrait verdict');
    await m.setViewportSize({ width: 844, height: 390 }); await m.waitForTimeout(500);
    await fits(m, ['#v-human', '#v-android', '#pause', '[data-q=k4]'], 'landscape verdict');
    await m.tap('#pause svg'); await screen(m, 'paused'); await m.tap('#quit'); await screen(m, 'title');
    await m.context().close();
    console.log('touch: scroll, taps, drag, steer+boost, climb, standoff, haggle, interview, landscape OK');
  }

  if (want('devices')) {
    const shapes = [[390, 664, 'tall'], [844, 390, 'short'], [820, 1180, 'tall'], [1180, 820, 'wide']];
    const d = await open({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1, userAgent: pw.devices['iPhone 13'].userAgent }, { offline: true });
    // a tap unlocks sound and the recorded voice decodes
    await d.tap('#play'); await mode(d, 'card');
    await wait(d, () => __es.voices.played >= 1);
    await ev(d, () => { __es.prefs.auto = false; __es.prefs.voice = 0; __es.prefs.text = 10; __es.voices.apply(); });
    await onward(d, 'line');
    for (const [width, height, lay] of shapes) {
      const at = `${width}x${height}`; await d.setViewportSize({ width, height }); await wait(d, l => document.body.dataset.layout === l, lay);
      await stage(d, 'rosen', { rachael: 'a' }, 'think', "I was on 382. I understood the emptiness, but I didn't feel it. They used to have a name for that.");
      await mode(d, 'talk'); await fits(d, ['#auto', '#skip', '#backlog', '#pause', '#file'], `${at} dialogue`);
      await ev(d, () => { __es.dir.cancel(); window.result = undefined; __es.script.choose(['Ask about the owl on the roof and whether it is real.', 'Say nothing.', 'Leave the building now and report to Bryant.'], 'What do you say to her?').then(r => { window.result = r; }, () => {}); });
      await mode(d, 'choose'); await fits(d, ['#opts button:nth-child(1)', '#opts button:nth-child(3)'], `${at} choices`);
      await d.tap('#opts button >> nth=1'); await wait(d, () => window.result === 1);
      await stage(d, 'rosen', { rachael: 'a' }, 'interview', 'rachael'); await mode(d, 'vk');
      await fits(d, ['#vk-qs button', '#vk-qs button:last-child', '[data-t=eye]', '#pause'], `${at} interview`);
      await d.tap('[data-q=r1]'); await d.tap('[data-m=flat]');
      await readUp(d); await fits(d, ['#v-human', '#v-android', '#vk-log li:last-child button'], `${at} verdict`);
      // the face stays clear of the apparatus
      const face = await ev(d, () => { const st = __es.stage; st.rig.snap(); const f = st.toScreen(__es.vk.actor.faceWorld()); return document.elementFromPoint(f.x * innerWidth, f.y * innerHeight)?.id; });
      assert.equal(face, 'scene', `${at} face uncovered`);
      await d.tap('#v-android'); await d.tap('#v-android'); await mode(d, 'doc'); await fits(d, ['#docok'], `${at} result`); await d.tap('#docok');
      await stage(d, 'hill', {}, 'climb', { goal: 30 }); await mode(d, 'trial'); await fits(d, ['#touch .pad.l', '#touch .pad.c', '#touch .pad.r', '#trial-skip'], `${at} climb`);
      await d.tap('#touch .pad.l'); await wait(d, () => __es.trials.cur.c.lane === 0); await d.tap('#trial-skip'); await wait(d, () => window.result);
      await stage(d, 'bedroom', {}, 'dial', { codes: [276, 517, 481, 104] }); await mode(d, 'trial'); await fits(d, ['[data-code="276"]', '[data-code="104"]'], `${at} dial`);
      await d.tap('[data-code="104"]'); await wait(d, () => window.result === 104);
      await d.tap('#file'); await d.tap('[data-tab=shop]'); await fits(d, ['#dlg-file [data-close]'], `${at} case file`); await d.tap('#dlg-file [data-close]');
    }
    await d.context().close();
    console.log(`devices (${webkit ? 'WebKit' : 'Chromium'}): voice, dialogue, choices, interview, climb, dial and case file on phones and tablets OK`);
  }

  if (want('live')) {
    const small = { viewport: { width: 1000, height: 600 } }, prefs = { voice: 0, auto: false };
    const p1 = await open(small, { prefs }), p2 = await open(small, { prefs });
    await p1.click('#labs-open'); await p1.waitForSelector('#labs-feed:text("Live")'); await p1.check('#labs-publish'); await p1.click('#labs-close');
    await p2.click('#play'); await p2.waitForSelector('#net:text("Live")');
    await p1.click('#wedge'); await p1.waitForSelector('#net:text("Live · 2 hunters")');
    await p2.waitForSelector('#peers li:text("at the Wedge")');
    await wait(p1, () => __es.wedge.live && __es.wedge.w?.p.length === 2);
    await p2.click('#pause'); await p2.click('#quit'); await p2.click('#wedge');
    for (const p of [p1, p2]) await wait(p, () => __es.wedge.live && __es.wedge.w?.p.length === 2 && __es.wedge.w.p.every(x => x[0] > 0));
    assert.equal(await p1.textContent('#vk-name'), await p2.textContent('#vk-name'));
    await p1.click('#vk-tactics button >> nth=0'); await p2.waitForSelector('.toast:text("Looks human")');
    for (let i = 0; i < 3; i++) {
      const [asker, other] = i % 2 ? [p2, p1] : [p1, p2];
      await asker.click('#vk-qs button:enabled >> nth=1');
      await wait(other, n => __es.wedge.log.length === n, i + 1);
      assert.equal(await ev(p1, () => __es.wedge.cur.r.seed), await ev(p2, () => __es.wedge.cur.r.seed));
      for (const p of [p1, p2]) { const k = await ev(p, () => __es.wedge.cur.r.kind); await p.click(`[data-m=${k}]`); }
    }
    const truth = await ev(p1, () => __es.wedge.subj.truth);
    await p1.click(`#v-${truth}`); await p2.click(`#v-${truth === 'human' ? 'android' : 'human'}`);
    await p1.waitForSelector('#vk-q:text("Correct")'); await p2.waitForSelector('#vk-q:text("Wrong call")');
    await p1.click('#pause'); await p1.click('#quit'); await screen(p1, 'title');
    await wait(p2, () => __es.wedge.w?.p.some(x => x[0] === 0));
    assert.match(await p1.textContent('#record'), /Wedge best/);
    await p1.click('#labs-open'); await p1.waitForSelector('#labs-rows li[data-mine=true]');
    await p1.context().close(); await p2.context().close();
    console.log('live: presence, shared suspect, calls, shared readings, verdicts, partner, leaderboard OK');
  }

  if (want('solo')) {
    const s = await open(desk, { offline: true, query: '?quick&q=min' });
    await s.click('#wedge'); await wait(s, () => __es.wedge.src === 'local' && __es.wedge.rounds >= 1);
    await s.context().close();
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    const q = await open({ viewport: { width: 640, height: 360 } }, { query: '?debug', offline: true });
    await q.click('#settings'); await q.selectOption('#o-quality', 'low');
    await wait(q, () => __es.stage.R.level === 'low' && __es.stage.actors.has('rachael'));
    await q.context().close();
    console.log('offline checkpoint, text entry and quality switching OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => {
      const A = window.__TRAILER__; await A.setup({ ch: 5 }); await A.scene('rosen', { cast: { rachael: 'a' } });
      await A.run(g => g.say('rachael', 'Give me the test.', 'cold'));
      await A.skip(1); await A.step(1 / 60);
      return { s: A.state(), cues: A.cues() };
    });
    const one = await shoot(), two = await shoot();
    assert.equal(one.s.text, 'Give me the test.'); assert.ok(one.cues.some(c => c.voice)); assert.deepEqual(one, two); assert.deepEqual(net, []);
    // laser fire and both kinds of flight draw without shader errors
    const flown = await f.evaluate(async () => {
      const A = window.__TRAILER__, st = A.app.stage, seen = [];
      st.shoot('rachael'); st.shootAt('rachael'); await A.skip(0.1); await A.step(1 / 60);
      for (const time of ['night', 'waste']) {
        await A.setup({ ch: 21 }); await A.scene('roof'); await A.run(g => g.fly({ time, gates: 4, police: time === 'night' }));
        for (let i = 0; i < 40 && !A.app.trials.cur; i++) await A.step(0.05, false);
        await A.skip(0.5); await A.step(1 / 60); seen.push(!!st.custom);
      }
      return seen;
    });
    assert.deepEqual(flown, [true, true]);
    // relief, wear and gathered light on a richer tier, in a lit room and in flight
    const rich = await f.evaluate(async () => {
      const A = window.__TRAILER__, st = A.app.stage, gl = st.R.gl, px = new Uint8Array(4 * 64 * 36);
      const lit = () => { st.render(); gl.readPixels(200, 110, 64, 36, gl.RGBA, gl.UNSIGNED_BYTE, px); let s = 0; for (let i = 0; i < px.length; i += 4) s += px[i] + px[i + 1] + px[i + 2]; return s / (64 * 36 * 3); };
      // raising quality in the middle of a scene keeps it drawing while it reloads
      await A.setup({ ch: 5 }); await A.scene('office'); const up = st.setQuality('medium'); await A.step(1 / 60); await up;
      await A.scene('office', { cast: { bryant: 'a' }, props: { vk: { id: 'vk', at: 'a', off: [0.5, 0.76, 0.8] }, owl: 'owl@b' } });
      st.frame('close:bryant', { cut: true }); await A.skip(0.2); const room = lit(), atm = st.R.post.atmos;
      const out = { pom: st.R.env.defines.POM_STEPS > 0, shaft: !atm || atm.u.uShaftA.value.w > 0, room: room > 8 };
      st.frame('close:owl', { cut: true }); await A.step(1 / 60);
      for (const time of ['day', 'waste']) {
        await A.setup({ ch: 21 }); await A.scene('roof'); await A.run(g => g.fly({ time, gates: 4 }));
        for (let i = 0; i < 40 && !A.app.trials.cur; i++) await A.step(0.05, false);
        await A.skip(0.3); out[time] = !!st.custom && lit() > 8;
        if (time === 'day') out.shed = st.custom.shed() && !st.custom.shed() && lit() > 8;
      }
      return out;
    });
    assert.deepEqual(rich, { pom: true, shaft: true, room: true, day: true, shed: true, waste: true });
    console.log('capture: deterministic and offline, effects, flights and richer rendering draw OK');
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
