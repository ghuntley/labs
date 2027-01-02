// Real keyboard, mouse and multi-touch input, two live profiles, saves,
// leaderboard, offline play and deterministic capture.
// Needs serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const pw = createRequire(import.meta.url)('playwright-core');
const url = process.env.HYPERION_URL ?? 'http://localhost:8766/games/hyperion/';
const only = process.env.ONLY, live = !!process.env.HYPERION_SMOKE; // smoke runs publish no scores
const webkit = process.env.ENGINE === 'webkit'; // ENGINE=webkit runs the suite in Safari's engine
const browser = webkit ? await pw.webkit.launch() : await pw.chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.env.GL_ARGS?.split(' ') ?? [])] });
const errors = [];
const desk = { viewport: { width: 1280, height: 720 } }, small = { viewport: { width: 800, height: 450 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };

const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const wait = (p, fn, arg) => p.waitForFunction(fn, arg);
const ev = (p, fn, arg) => p.evaluate(fn, arg);
const want = k => (!only || only.split(',').includes(k)) && !(webkit && k === 'touch'); // multi-touch is driven over CDP
async function open(opts = desk, { offline = false, query = '?debug&q=min' } = {}) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  p.setDefaultTimeout(60000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query);
  if (!query.includes('trailer')) { await screen(p, 'title'); await wait(p, () => window.HYP); }
  return p;
}
const playing = (p, id) => wait(p, id => HYP.screen === 'play' && HYP.game && (!id || HYP.game.scene.id === id) && document.getElementById('hud').dataset.state, id);
const enter = async (p, id) => { await ev(p, id => { HYP.launch(HYP.SCENES.findIndex(s => s.id === id)); }, id); await playing(p, id); await ev(p, () => { HYP.game.god = true; }); };
// Step past any lines spoken before the action.
const act = p => ev(p, () => { const g = HYP.game; if (g.script && g.talk) g.skipTalk(); });
const go = async (p, id) => { await enter(p, id); await act(p); await wait(p, () => document.getElementById('talk').hidden); };
const end = p => ev(p, () => { HYP.game.finish(); HYP.game.skipTalk(); });
const speaking = (p, id) => wait(p, id => HYP.voice.speaking && HYP.voice.time > 0.1 && (!id || HYP.voice.cur.c.id === id), id);
const toStop = p => ev(p, () => { const g = HYP.game, s = g.stops.find(s => g.open(s)); g.p.x = s.x + 0.8; g.p.z = s.z + 0.8; });
// Hold a note on the line so a slow test frame cannot miss it.
const holdNote = p => ev(p, () => { const g = HYP.game, n = g.notes.find(n => !n.st); const step = g.stepRhythm.bind(g); g.stepRhythm = (dt, i) => { if (!n.st) g.clockR = n.t; step(dt, i); }; return n.lane; });

try {
  if (want('desk')) {
    const a = await open();
    assert.equal(await ev(a, () => !!HYP.sound.c), false, 'no audio before a gesture');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close'); }
    await a.click('#settings'); await a.fill('#o-shake', '0'); await a.keyboard.press('Escape'); await wait(a, () => !document.querySelector('dialog[open]'));
    await a.click('#m-solo'); await a.click('#play'); await playing(a, 'balcony');
    assert.equal(await a.textContent('#net'), 'Solo'); assert.equal(await ev(a, () => HYP.view.opts.shake), 0);
    await speaking(a, 'balcony.0'); await wait(a, () => HYP.game.talk.t > 0.2); await a.keyboard.press('Space'); await wait(a, () => !HYP.game.talk && !HYP.voice.cur);
    await wait(a, () => HYP.sound.c?.state === 'running' && HYP.sound.cur);
    const lane = await holdNote(a); await a.keyboard.press(['KeyD', 'KeyF', 'KeyJ', 'KeyK'][lane]); await wait(a, () => HYP.game.got === 1);
    await end(a); await a.waitForSelector('#result:not([hidden])');
    assert.ok(await a.locator('#rnotes .entry').count() >= 7, 'front matter is offered');
    await a.click('#rgo'); await playing(a, 'holopit');

    const z0 = await ev(a, () => HYP.game.p.z);
    await a.keyboard.down('KeyW'); await wait(a, z => HYP.game.p.z < z - 1, z0); await a.keyboard.up('KeyW');
    const y0 = await ev(a, () => HYP.view.yaw);
    await a.mouse.move(600, 300); await a.mouse.down(); await a.mouse.move(700, 300, { steps: 5 }); await a.mouse.up();
    await wait(a, y => Math.abs(HYP.view.yaw - y) > 0.2, y0);
    await toStop(a); await a.waitForSelector('#prompt:not([hidden])');
    await a.keyboard.press('KeyE'); await a.waitForSelector('#talk:not([hidden])');
    await a.click('#more'); await a.waitForSelector('#talkdetail:not([hidden])');
    await wait(a, () => HYP.game.talk.t > 0.2); await a.keyboard.press('Space'); await wait(a, () => !HYP.game.talk);
    await a.keyboard.press('Tab'); await a.waitForSelector('#dlg-journal[open] .entry'); await a.click('#dlg-journal [data-close]');
    await screen(a, 'paused'); const frozen = await ev(a, () => HYP.game.t); await a.waitForTimeout(300); assert.equal(await ev(a, () => HYP.game.t), frozen);
    await a.keyboard.press('Escape'); await screen(a, 'play');

    // a choice by number key
    await ev(a, () => { const g = HYP.game; g.visit(g.stops.find(s => s.beats.some(b => b.opts))); g.skipTalk(); });
    await a.waitForSelector('#choices button'); await a.keyboard.press('Digit1'); await wait(a, () => HYP.game.talk?.reply);

    await ev(a, () => { const g = HYP.game; g.skipTalk(); g.visit(g.next); g.skipTalk(); g.choose(0); g.skipTalk(); });
    await wait(a, () => document.getElementById('talk').hidden);
    await a.click('#pause'); await a.click('#tochapters'); await screen(a, 'select');
    assert.equal(await a.locator('#chaplist li').count(), 12);
    await a.click('[data-ch=soldier]'); await a.click('[data-scene=bressia]'); await playing(a, 'bressia'); await act(a);
    await ev(a, () => { HYP.game.god = true; });
    await a.mouse.move(640, 360); await a.mouse.down(); await wait(a, () => HYP.game.p.heat > 0.1); await a.mouse.up();
    await a.keyboard.press('KeyK'); await wait(a, () => HYP.game.p.cd > 0);
    await a.keyboard.press('Space'); await wait(a, () => HYP.game.p.sinceRoll < 2);
    await ev(a, () => HYP.game.fail('Test failure')); await a.waitForSelector('#result.lost:not([hidden])');
    await a.click('#rgo'); await wait(a, () => HYP.screen === 'play' && HYP.game && !HYP.game.failed && HYP.game.fails === 1);

    await go(a, 'harvest'); await a.keyboard.press('KeyQ'); await wait(a, () => HYP.game.p.shift > 0);
    await go(a, 'liftoff');
    await a.keyboard.down('KeyD'); await wait(a, () => HYP.game.fx > 5); await a.keyboard.up('KeyD');
    await a.keyboard.down('ShiftLeft'); await wait(a, () => HYP.game.boosting); await a.keyboard.up('ShiftLeft');
    await go(a, 'valley'); await end(a); await a.click('#rgo'); await screen(a, 'ending');
    await a.click('#ehome'); await screen(a, 'title');
    if (!live) { await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close'); }
    await a.reload(); await screen(a, 'title');
    assert.match(await a.textContent('#record'), /2\/96 scenes/); assert.equal(await a.textContent('#playlabel'), 'Continue');
    await a.context().close();
    console.log('desktop: audio, settings, rhythm, movement, look, dialogue, choice, journal, pause, chapters, combat, retry, flight, ending, saves OK');
  }

  if (want('save')) {
    const s = await open(small, { offline: true });
    assert.equal(await s.textContent('#playlabel'), 'Begin the pilgrimage');
    await s.click('#chapters'); await s.click('[data-ch=treeship]'); await s.click('[data-scene=table]'); await playing(s, 'table');
    await ev(s, () => { HYP.game.advance(); HYP.game.advance(); }); await wait(s, () => HYP.mark?.line === 2);
    await s.reload(); await screen(s, 'title');
    assert.equal(await s.textContent('#playlabel'), 'Continue'); assert.equal(await ev(s, () => HYP.SCENES[HYP.progress.at].id), 'table');
    await s.click('#play'); await playing(s, 'table'); assert.equal(await ev(s, () => HYP.game.talk.i), 2);
    await go(s, 'keats');
    await ev(s, () => { const g = HYP.game, st = g.next; g.p.x = st.x; g.p.z = st.z; g.visit(st); g.skipTalk(); g.choose(0); g.skipTalk(); });
    await s.click('#pause'); assert.match(await s.textContent('#pausenote'), /saved automatically/);
    await s.click('#quit'); await screen(s, 'title');
    await s.reload(); await screen(s, 'title'); await s.click('#chapters');
    assert.match(await s.textContent('[data-scene=keats]'), /Resume/);
    await s.click('[data-scene=keats]'); await playing(s, 'keats');
    assert.equal(await ev(s, () => HYP.game.stops[0].done && HYP.game.score > 0), true);
    await s.click('#pause'); await s.click('#restart'); await wait(s, () => HYP.screen === 'play' && HYP.game && !HYP.game.stops[0].done);
    await s.context().close();
    console.log('autosave: mid-scene resume after reload, from the title and chapter list, restart OK');
  }

  if (want('voice')) {
    const v = await open(small, { offline: true });
    await v.click('#m-solo');
    await enter(v, 'savanna'); await speaking(v, 'savanna.0');
    assert.equal(await v.textContent('#talkwho'), 'Brawne Lamia');
    assert.equal(await v.getAttribute('#hud', 'data-voice'), 'on');
    await wait(v, () => HYP.sound.voicing);
    // measure that sound really reaches the voice bus
    await ev(v, () => { const an = HYP.sound.c.createAnalyser(); HYP.sound.vox.connect(an); window.level = () => { const d = new Float32Array(2048); an.getFloatTimeDomainData(d); return Math.max(...d.map(Math.abs)); }; });
    await wait(v, () => window.level() > 0.02);
    // the speaker's face and body act the line
    await wait(v, () => { const f = HYP.view.hero, W = f.u.uFace.value, S = f.def.face.at; return f.open > 0.2 && W[S.aa] + W[S.oo] + W[S.ee] > 0.1; });
    await wait(v, () => { const f = HYP.view.hero; return f.feel.smile > 0.2 && f.talkW > 0.5 && f.gesture.startsWith('say'); });
    assert.equal(await v.getAttribute('#scene', 'data-mood'), 'joke');
    await wait(v, () => [...HYP.view.figs.values()].some(f => f.hearW > 0.5 && f.feel.smile > 0.05 && f.feel.smile < HYP.view.hero.feel.smile));
    await v.keyboard.press('Escape'); await screen(v, 'paused');
    const at = await ev(v, () => HYP.voice.time); await v.waitForTimeout(400);
    assert.equal(await ev(v, () => HYP.voice.time), at); assert.equal(await ev(v, () => HYP.voice.speaking), false);
    await v.keyboard.press('Escape'); await screen(v, 'play'); await wait(v, t => HYP.voice.time > t, at);
    await ev(v, () => { const c = HYP.voice; c.pause(); c.cur.at = c.cur.buf.duration - 0.2; c.resume(); });
    await wait(v, () => HYP.game.talk.i >= 1); await wait(v, () => HYP.voice.speaking);   // flows on by itself
    await v.keyboard.press('KeyT'); assert.equal(await ev(v, () => HYP.prefs.auto), false);
    await wait(v, () => document.getElementById('autotalk').getAttribute('aria-pressed') === 'false');
    await ev(v, () => { const c = HYP.voice; c.pause(); c.cur.at = c.cur.buf.duration - 0.2; c.resume(); });
    const held = await ev(v, () => HYP.game.talk.i);
    await wait(v, () => HYP.voice.since > 1.2); assert.equal(await ev(v, () => HYP.game.talk.i), held, 'waits with Auto off');
    await v.click('#autotalk'); await wait(v, i => HYP.game.talk.i > i, held);

    await v.click('#pause'); await v.click('#settings2'); await v.fill('#o-voice', '0.5'); await v.click('#o-subs');
    await wait(v, () => HYP.prefs.voice === 0.5 && Math.abs(HYP.sound.voxLevel - 0.5 * HYP.T.voiceGain) < 0.01);
    await v.click('#dlg-settings [data-close]'); await v.click('#resume');
    await wait(v, () => document.getElementById('talk').classList.contains('hush'));
    // a reply in several voices names each speaker
    await ev(v, () => { HYP.game.skipTalk(); }); await v.waitForSelector('#choices button');
    assert.equal(await ev(v, () => document.getElementById('talk').classList.contains('hush')), false, 'questions stay readable');
    await v.keyboard.press('Digit1'); await wait(v, () => HYP.voice.cur?.c.id.endsWith('r0'));
    assert.equal(await v.textContent('#talkwho'), 'Brawne Lamia');
    await enter(v, 'oleg');
    await ev(v, () => { HYP.game.skipTalk(); });
    await v.waitForSelector('#choices button'); await v.keyboard.press('Digit1'); await speaking(v, 'oleg.6r0');
    assert.match(await v.textContent('#talktext'), /Why the Bikura/);
    await wait(v, () => document.getElementById('talkwho').textContent === 'Father Duré');

    // narration in action, and what is left over at the end
    await enter(v, 'liftoff'); await speaking(v, 'liftoff.0'); assert.equal(await v.getAttribute('#hud', 'data-subs'), '0');
    await enter(v, 'skimmer'); await speaking(v, 'skimmer.0');
    await ev(v, () => HYP.game.finish()); await v.waitForSelector('#talk:not([hidden])'); assert.equal(await ev(v, () => HYP.voice.cur.c.id), 'skimmer.0');
    await v.click('#skiptalk'); await v.waitForSelector('#result:not([hidden])'); await wait(v, () => !HYP.voice.cur);

    await v.keyboard.press('Tab'); await v.waitForSelector('#dlg-journal[open]');
    await v.click('#j-skimmer + .entry .hear'); await wait(v, () => HYP.echo.speaking);
    await v.click('#dlg-journal [data-close]'); await wait(v, () => !HYP.echo.cur);
    await v.click('#settings2'); await v.fill('#o-voice', '0'); await v.click('#dlg-settings [data-close]'); await v.click('#resume');
    await enter(v, 'table'); await v.waitForSelector('#talk:not([hidden])'); await v.waitForTimeout(500);
    assert.equal(await ev(v, () => HYP.voice.cur), null); assert.equal(await v.getAttribute('#hud', 'data-subs'), '1', 'subtitles return when voices are off');
    await v.context().close();
    console.log('voice: playback, ducking, pause, auto-advance, volume, subtitles, speakers, narration, journal, off OK');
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
    await m.tap('#play'); await playing(m, 'balcony');
    await wait(m, () => document.getElementById('net').textContent === 'Offline');
    await speaking(m, 'balcony.0'); await m.tap('#autotalk'); assert.equal(await ev(m, () => HYP.prefs.auto), false); await m.tap('#autotalk');
    for (const id of ['#more', '#autotalk', '#skiptalk', '#next']) { const [x, y] = await mid(id); assert.ok(x > 0 && x < 390, id); }
    assert.ok(await ev(m, () => { const r = document.getElementById('next').getBoundingClientRect(); return r.right <= innerWidth; }), 'dialogue buttons fit a phone');
    await wait(m, () => HYP.game.talk.t > 0.2); await m.tap('#next'); await wait(m, () => !HYP.game.talk);
    const lane = await holdNote(m); await touch('touchStart', await mid(`[data-lane="${lane}"]`)); await touch('touchEnd'); await wait(m, () => HYP.game.got === 1);

    await go(m, 'bressia');
    const fire = await mid('#t-act', 1);
    await touch('touchStart', [90, 650]); await touch('touchMove', [110, 650]); await touch('touchMove', [140, 650]);
    await touch('touchStart', [140, 650], fire);
    await wait(m, () => HYP.game.p.speed > 1 && HYP.game.p.heat > 0.1);
    assert.equal(await m.getAttribute('#t-act', 'aria-pressed'), 'true');
    await touch('touchEnd'); await wait(m, () => HYP.input.touch.x === 0 && !HYP.input.touch.held.size);
    await touch('touchStart', await mid('[data-act=dodge]')); await touch('touchEnd'); await wait(m, () => HYP.game.p.sinceRoll < 3);
    await touch('touchStart', [90, 650]); await touch('touchMove', [120, 600]); await touch('touchCancel');
    await wait(m, () => HYP.input.touch.x === 0 && !document.getElementById('stick').classList.contains('on'));
    assert.equal(await ev(m, () => visualViewport.scale), 1);

    await go(m, 'keats');
    const y0 = await ev(m, () => HYP.view.yaw);
    await touch('touchStart', [300, 450]); for (let x = 290; x > 200; x -= 15) await touch('touchMove', [x, 450]); await touch('touchEnd');
    await wait(m, y => Math.abs(HYP.view.yaw - y) > 0.2, y0);
    await toStop(m); await m.tap('#prompt'); await m.waitForSelector('#talk:not([hidden])'); assert.ok(await m.isHidden('#touch'));
    await wait(m, () => HYP.game.talk.t > 0.2); const i0 = await ev(m, () => HYP.game.talk.i);
    await m.tap('#next'); await wait(m, i => !HYP.game.talk || HYP.game.talk.i > i, i0);

    await go(m, 'harvest');
    await m.tap('#pause svg'); await screen(m, 'paused');
    await m.tap('#settings2'); await m.tap('#o-invert'); assert.equal(await ev(m, () => HYP.prefs.invert), true);
    await m.tap('#dlg-settings [data-close]'); await m.tap('#resume'); await screen(m, 'play');
    await m.setViewportSize({ width: 844, height: 390 }); await wait(m, () => HYP.hud.w === 844);
    for (const id of ['#t-act', '[data-act=alt]', '[data-act=dodge]', '[data-act=special]', '#pause', '#journalbtn']) {
      const [x, y] = await mid(id);
      assert.ok(await ev(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`);
    }
    await m.tap('#pause'); await m.tap('#quit'); await screen(m, 'title');
    await m.tap('#chapters'); await m.tap('[data-ch=treeship]'); await m.tap('[data-scene=table]'); await playing(m, 'table');
    await m.tap('#skiptalk'); await m.tap('#choices button >> nth=0'); await wait(m, () => HYP.game.talk?.reply);
    await m.context().close();
    console.log('touch: scrolling, rhythm, move+fire, dodge, cancel, look, dialogue, settings, landscape, chapters, offline OK');
  }

  if (want('layout')) {
    // Words in play keep to the edges on phones, tablets and desktops, and every control can be reached.
    const sizes = (process.env.SIZES ?? '1280x720,390x844t,844x390t,360x640t,820x1180t,1180x820t').split(',');
    const probe = () => {
      const W = innerWidth, H = innerHeight, bad = [], $ = id => document.getElementById(id);
      const seen = e => { if (!e.getClientRects().length || getComputedStyle(e).visibility === 'hidden') return false; for (let a = e; a; a = a.parentElement) if (+getComputedStyle(a).opacity < 0.05) return false; return true; };
      const walk = document.createTreeWalker($('hud'), NodeFilter.SHOW_TEXT);
      for (let n; (n = walk.nextNode());) {
        const e = n.parentElement; if (!n.textContent.trim() || e.closest('#result') || !seen(e)) continue;
        const r = document.createRange(); r.selectNodeContents(n); const clip = e.closest('.scroll,#roster')?.getBoundingClientRect(), id = e.id || e.parentElement.id;
        for (const c of r.getClientRects()) {
          const t = clip ? Math.max(c.top, clip.top) : c.top, b = clip ? Math.min(c.bottom, clip.bottom) : c.bottom; if (b <= t) continue;
          if (c.left < -1 || c.right > W + 1 || t < -1 || b > H + 1) bad.push(`${id} off screen`);
          if (b > H * 0.4 && t < H * 0.6 && c.right > W * 0.25 && c.left < W * 0.75) bad.push(`${id} mid screen`);
        }
      }
      for (const b of document.querySelectorAll('#hud button, #touch button')) {
        if (!seen(b) || b.disabled || b.closest('#choices')) continue;
        const r = b.getBoundingClientRect();
        if (!b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))) bad.push(`${b.id || b.dataset.act} covered`);
      }
      const bark = $('bark'), br = bark.getBoundingClientRect();
      if (seen(bark)) for (const b of document.querySelectorAll('#touch button')) { const r = b.getBoundingClientRect(); if (seen(b) && r.left < br.right - 4 && r.right > br.left + 4 && r.top < br.bottom - 8 && r.bottom > br.top + 8) bad.push(`subtitle over ${b.dataset.act}`); }
      const body = $('talkbody'); if (seen(body) && $('talkdetail').hidden && body.scrollHeight > body.clientHeight + 4) bad.push('dialogue cut off');
      return [...new Set(bad)];
    };
    const [first] = sizes, dims = s => { const [width, height] = s.replace('t', '').split('x').map(Number); return { width, height }; };
    const L = await open({ viewport: dims(first), hasTouch: true }, { offline: true });
    await L.addStyleTag({ content: '#hud *{transition:none!important;animation:none!important}' });
    await ev(L, () => { HYP.prefs.auto = false; HYP.prefs.live = false; });
    const fails = [];
    const each = async (what, setup) => {
      for (const s of sizes) {
        await L.setViewportSize(dims(s)); await wait(L, w => HYP.hud.w === w, dims(s).width);
        await ev(L, t => HYP.input.setDevice(t ? 'touch' : 'keys'), s.endsWith('t'));
        if (setup) await ev(L, setup);
        await ev(L, () => { HYP.hud.update(HYP.game, 0, HYP.input.device); HYP.hud.voice(HYP.game, false); });
        for (const f of await ev(L, probe)) fails.push(`${s} ${what}: ${f}`);
      }
    };
    const speak = () => { const g = HYP.game, b = { s: 'consul', t: 'In later years Siri faced down an angry mob on the steps of the Hegemony consulate. She was elected four times to the All Thing.' }; g.bark = b; g.barkT = 99; g.holdBark = true; HYP.hud.handle(g, { type: 'bark', b }); };
    const party = () => { const h = HYP.hud; h.vis('party', true); h.vis('rally', true); h.text('rally', 'Rally'); h.text('net', 'Live · 3'); h.cls('net', 'live', true); document.getElementById('roster').innerHTML = '<li class=here><span>Pilgrim 123</span><span>here · 40%</span></li><li class=here><span>Pilgrim 77</span><span>here · 9%</span></li>'; };
    await ev(L, `window.speak=${speak};window.party=${party};window.calm=()=>{HYP.hud.bannerT=0.001;HYP.hud.update(HYP.game,0.01,'keys')};`);
    await go(L, 'harvest');
    await each('opening', () => { HYP.hud.banner('The Soldier\'s Tale · The War Lovers', 'The Lord of Pain', 'Bend time and break the Ouster perimeter', 99, true); speak(); });
    await each('fight', () => { calm(); speak(); party(); HYP.hud.feed('Perfect dodge +50'); });
    await go(L, 'woods'); await each('duel', () => { speak(); party(); HYP.hud.banner('Wave 2 of 3', 'They come', '', 99); });
    await go(L, 'liftoff'); await each('flight', () => { calm(); speak(); if (!HYP.game.locks.length) HYP.game.locks.push({ id: 9999, ox: 0, oy: 0, t: 0, warn: 999, r: 3 }); });
    await go(L, 'gate'); await each('rhythm', () => { calm(); speak(); HYP.hud.judge('“Hyperion”', 99); });
    await go(L, 'keats'); await toStop(L); await L.waitForSelector('#prompt:not([hidden])');
    await each('prompt', () => calm());
    await ev(L, () => HYP.game.visit(HYP.game.near)); await L.waitForSelector('#talk:not([hidden])');
    await each('dialogue', () => { HYP.hud.text('talktext', "I climb the steep hill to Siri's tomb on the day the islands return to the shallows of the Equatorial Archipelago. The day is perfect and I hate it for being so."); });
    await ev(L, () => HYP.hud.toggleLore()); await each('lore'); await ev(L, () => HYP.hud.toggleLore());
    await enter(L, 'afterkassad');
    await ev(L, () => { const g = HYP.game; for (let i = 0; i < 40 && g.talk; i++) { g.skipTalk(); if (g.line.q?.includes('tree travels')) break; g.choose(0); } });
    await L.waitForSelector('#choices button'); await each('choice', () => calm());
    await go(L, 'village');
    await ev(L, () => { const g = HYP.game; g.visit(g.stops.find(s => s.beats.some(b => b.q?.includes('Three Score')))); g.skipTalk(); });
    await L.waitForSelector('#choices button'); await each('deduction', () => calm());
    assert.deepEqual(fails, []);
    await L.context().close();
    console.log(`layout: words at the edges and controls reachable at ${sizes.join(' ')} OK`);
  }

  if (want('devices')) {
    // Tap through every kind of play on a phone and a tablet. Runs in WebKit too.
    for (const name of ['iPhone 13', 'iPhone 13 landscape', 'iPad Mini', 'iPad Mini landscape']) {
      const d = await open({ ...pw.devices[name], deviceScaleFactor: 1 }, { offline: true });
      await ev(d, () => { HYP.prefs.auto = false; });
      const fits = async sel => { const b = await d.locator(sel).first().boundingBox(), v = d.viewportSize(); assert.ok(b && b.x >= -1 && b.y >= -1 && b.x + b.width <= v.width + 1 && b.y + b.height <= v.height + 1, `${name}: ${sel} on screen`); };
      await fits('#play'); await d.tap('#settings'); await fits('#dlg-settings [data-close]'); await d.tap('#o-hints'); await d.tap('#o-hints'); await d.tap('#dlg-settings [data-close]');
      await d.tap('#play'); await playing(d, 'balcony'); await speaking(d, 'balcony.0');
      await wait(d, () => HYP.game.talk.t > 0.2); await d.tap('#next'); await wait(d, () => !HYP.game.talk);
      const lane = await holdNote(d); await d.tap(`[data-lane="${lane}"]`); await wait(d, () => HYP.game.got === 1);
      await end(d); await d.waitForSelector('#result:not([hidden])'); await fits('#rgo'); await d.tap('#rgo'); await playing(d, 'holopit');
      // the stick, driven with pointer events where real drags are unavailable
      await ev(d, () => { const z = document.getElementById('stickzone'), r = document.getElementById('stick').getBoundingClientRect(), x = r.left + 60, y = r.top + 60;
        window.stick = (type, dy) => z.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y + dy, bubbles: true, cancelable: true })); stick('pointerdown', 0); stick('pointermove', -50); });
      await wait(d, () => HYP.game.p.speed > 1); await ev(d, () => stick('pointerup', -50)); await wait(d, () => HYP.input.touch.y === 0);
      await toStop(d); await d.tap('#prompt'); await d.waitForSelector('#talk:not([hidden])'); await d.tap('#more'); await d.waitForSelector('#talkdetail:not([hidden])');
      await d.tap('#skiptalk'); await wait(d, () => !HYP.game.talk || HYP.game.line.q);
      await go(d, 'harvest'); await d.tap('[data-act=special]'); await wait(d, () => HYP.game.p.shift > 0);
      await d.tap('[data-act=dodge]'); await wait(d, () => HYP.game.p.sinceRoll < 3);
      await go(d, 'liftoff'); await d.tap('[data-act=dodge]'); await wait(d, () => HYP.game.evadeCd > 0);
      await d.tap('#journalbtn'); await d.waitForSelector('#dlg-journal[open]'); await d.tap('#dlg-journal [data-close]'); await screen(d, 'paused'); await fits('#resume');
      await d.tap('#tochapters'); await screen(d, 'select'); await d.tap('[data-ch=treeship]'); await d.tap('[data-scene=table]'); await playing(d, 'table');
      await d.tap('#skiptalk'); await d.tap('#choices button >> nth=0'); await wait(d, () => HYP.game.talk?.reply);
      await d.context().close();
    }
    console.log('devices: phone and tablet, upright and sideways OK');
  }

  if (want('live')) {
    const p1 = await open(small), p2 = await open(small);
    await go(p1, 'agincourt'); await wait(p1, () => HYP.link.status === 'live');
    await go(p2, 'agincourt');
    for (const p of [p1, p2]) { await wait(p, () => HYP.link.peers.size >= 1 && HYP.view.peerFigs.size >= 1); await p.waitForSelector('#party:not([hidden])'); }
    await ev(p2, () => { HYP.game.p.x = 7; });
    await wait(p1, () => [...HYP.link.peers.values()].some(q => Math.abs(q.x - 7) < 0.3));
    await ev(p1, () => { HYP.game.p.hp = 40; HYP.game.p.hurtT = -100; });
    await p2.click('#rally'); await wait(p1, () => HYP.game.p.hp >= 60);
    await wait(p1, () => HYP.link.world.faith > 0);
    await ev(p1, () => { const g = HYP.game, f = g.aid.bind(g); g.aid = (...a) => { window.aided = true; f(...a); }; });
    await wait(p2, () => { HYP.link.emit(1); return true; }); await wait(p1, () => window.aided);
    await go(p2, 'keats'); await wait(p1, () => { const k = HYP.SCENES.findIndex(s => s.id === 'keats'); return [...HYP.link.peers.values()].some(q => q.scene === k) && HYP.view.peerFigs.size <= HYP.link.here.length; });
    await p1.click('#pause'); await p1.click('#follow button'); await playing(p1, 'keats');
    await wait(p2, () => HYP.link.here.length >= 1);
    await p2.keyboard.press('Escape'); await screen(p2, 'paused'); await wait(p1, () => HYP.link.here.length === 0);
    await p2.click('#resume'); await wait(p1, () => HYP.link.here.length === 1);
    await p1.context().close(); await p2.context().close();
    console.log('live: presence, movement, rally, fellowship, aid, follow, pause and rejoin OK');
  }

  if (want('text')) {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    const q = await open({ viewport: { width: 640, height: 360 } }, { query: '?debug', offline: true });
    await wait(q, () => HYP.demo);
    await q.click('#settings'); await q.fill('#o-focus', '0.5'); assert.equal(await ev(q, () => HYP.view.opts.focus), 0.5);
    await q.selectOption('#o-quality', 'low'); await wait(q, () => HYP.view.R.level === 'low');
    await q.click('#dlg-settings [data-close]'); await go(q, 'holopit'); await q.waitForTimeout(800);
    const pbr = await ev(q, () => { let all = 0, lit = 0, mapped = 0; HYP.view.R.scene.traverse(o => { if (!o.isMesh || !o.visible) return; for (const m of [].concat(o.material)) { if (m.transparent || m.isShaderMaterial) continue; all++; if (m.isMeshStandardMaterial) lit++; if (m.normalMap) mapped++; } }); return { all, lit, mapped }; });
    assert.ok(pbr.all > 5 && pbr.lit === pbr.all && pbr.mapped > 0, `surfaces are physically based: ${JSON.stringify(pbr)}`);
    await q.context().close();
    console.log('text entry and live quality switching OK');
  }

  if (want('render')) {
    // Each quality tier compiles and draws its surfaces, light and post effects.
    const r = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=low' });
    await wait(r, () => window.__TRAILER__);
    const look = (id, level) => ev(r, async ([id, level]) => {
      const A = window.__TRAILER__, v = A.view; if (v.R.level !== level) v.setQuality(level);
      await A.scene(id, { skip: 1, warm: 0.6 }); A.step(); A.step();
      const gl = v.R.gl, c = document.createElement('canvas'); c.width = 32; c.height = 18; const x = c.getContext('2d');
      v.render(A.game, 0); x.drawImage(v.R.canvas, 0, 0, 32, 18);
      const px = x.getImageData(0, 0, 32, 18).data; let sum = 0, sq = 0; for (let i = 0; i < px.length; i += 4) { const l = (px[i] + px[i + 1] + px[i + 2]) / 3; sum += l; sq += l * l; }
      const n = px.length / 4, mean = sum / n;
      return { fx: v.R.canvas.dataset.fx.split(' '), mean, spread: Math.sqrt(Math.max(0, sq / n - mean * mean)), err: gl.getError(), contact: v.contact.n, dressed: v.sc.dressed };
    }, [id, level]);
    const base = ['pbr', 'hdri', 'aces', 'fog', 'ao', 'contact', 'bounce', 'rim', 'bloom', 'dof', 'relief', 'wear', 'scatter', 'volume', 'decals', 'clutter', 'trim'];
    for (const [id, level, more] of [['ciceros', 'low', []], ['office', 'medium', ['gi']], ['merrick', 'high', ['gi']]]) {
      const s = await look(id, level);
      for (const f of [...base, ...more]) assert.ok(s.fx.includes(f), `${level} ${id} lacks ${f}: ${s.fx}`);
      assert.equal(s.err, 0); assert.ok(s.mean > 4 && s.mean < 240 && s.spread > 3, `${level} ${id} is drawn: ${JSON.stringify(s)}`);
      assert.ok(s.contact > 0, 'figures cast contact shadows');
    }
    const out = await look('woods', 'medium'); assert.ok(out.dressed.props > 50 && out.dressed.decals > 10 && out.spread > 3);
    // figures left behind are released, and come back when needed
    const kept = await ev(r, async () => {
      const A = window.__TRAILER__, v = A.view;
      for (const id of ['table', 'asquith', 'bb', 'crypt', 'transline', 'office', 'oleg', 'bishop', 'merlin', 'savanna']) await A.scene(id, { warm: 0 });
      const gone = !v.B.consul; await A.scene('table', { warm: 0.2 }); A.step();
      return { gone, back: !!v.B.consul && !!v.hero, n: Object.keys(v.B).length, err: v.R.gl.getError() };
    });
    assert.ok(kept.gone && kept.back && kept.n <= 14 && kept.err === 0, JSON.stringify(kept));
    const min = await look('ciceros', 'min'); assert.ok(!min.fx.includes('relief') && !min.fx.includes('clutter') && min.spread > 3);
    await r.context().close();
    console.log('render: relief, wear, decals, clutter, light and post effects at every tier OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => {
      const A = window.__TRAILER__, s0 = await A.scene('agincourt', { seed: 4, skip: 5, hud: true });
      await A.say(0); A.skip(3); A.step(1 / 60); return { dt: A.state().t - s0.t, s: A.state(), cues: A.cues().map(c => c.n || c.clip) };
    });
    const one = await shoot(), two = await shoot();
    assert.ok(one.dt > 2); assert.equal(one.cues[0], 'agincourt.0'); assert.deepEqual(one, two); assert.deepEqual(net, []);
    await f.context().close();
    console.log('capture: deterministic and offline OK');
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
