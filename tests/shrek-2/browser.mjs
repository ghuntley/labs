// Real keyboard, mouse and multi-touch input, phone and tablet layouts, WebKit, resuming saved
// progress, two live profiles, the leaderboard, offline play and deterministic capture.
// Needs serve-realtime and playwright-core. S2_URL picks another address; ONLY=desk,touch narrows it.
import assert from 'node:assert/strict';
import { playwright, glArgs } from './tools/browser.mjs';

const { chromium, webkit, devices } = playwright();
const url = process.env.S2_URL ?? 'http://localhost:8766/games/shrek-2/';
const only = process.env.ONLY, want = k => !only || only.split(',').includes(k);
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: ['--no-sandbox', ...glArgs(), '--autoplay-policy=no-user-gesture-required'] });
const errors = [];
const desk = { viewport: { width: 1280, height: 720 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };
const BASE = '?fixture&nolock&q=min';

const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const mode = (p, m) => p.waitForSelector(`#hud[data-mode=${m}]`, { state: 'attached' });
const wait = (p, fn, arg, timeout) => p.waitForFunction(fn, arg, { timeout });
const ev = (p, fn, arg) => p.evaluate(fn, arg);
async function open(opts = desk, { offline = false, query = BASE, b = browser, at = 'title' } = {}) {
  const ctx = await b.newContext(opts), p = await ctx.newPage();
  p.setDefaultTimeout(45000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket|realtime/.test(m.text())) errors.push(m.text()); });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query); if (at) await screen(p, at);
  return p;
}
const pos = p => ev(p, () => [...__S2__.g.player.pos]);
const moved = (p, from, d = 1) => wait(p, ([f, d]) => { const q = __S2__.g.player.pos; return Math.hypot(q[0] - f[0], q[2] - f[2]) > d; }, [from, d]);
const toGoal = p => ev(p, () => __S2__.g.player.place([0, 0, 5]));
// Prompts ignore presses in their first moments, counted in game time.
const armed = p => wait(p, () => __S2__.g.ui.timing?.t > 0.2);
const win = p => ev(p, () => { const g = __S2__.g; for (const f of g.play.foes) g.play.knockOut(f, g.player); });
// Text drawn by the HUD must stay out of the middle of the screen and inside it.
const strays = p => ev(p, () => {
  const W = innerWidth, H = innerHeight, out = [];
  for (const e of document.querySelectorAll('#hud .goal, #hud .vitals, #hud .combo, #hud .tc>*, #hud .tally, #hud .party>*, #hud .bc>*, #hud .skip, #pause')) {
    const r = e.getBoundingClientRect(); if (!r.width || !r.height) continue;
    if (r.left < -2 || r.right > W + 2 || r.top < -2 || r.bottom > H + 2) out.push(e.className + ' off screen');
    if (r.left < W * 0.62 && r.right > W * 0.38 && r.top < H * 0.6 && r.bottom > H * 0.42) out.push(`${e.className} mid-screen ${Math.round(r.top)}-${Math.round(r.bottom)}`);
  }
  return out;
});
const crowd = p => ev(p, () => { const g = __S2__.g; g.banner('A Rather Long Chapter Title', 'Chapter 12', 30); g.toast('Secret found: the golden onion', 30); g.hint('Press {act} to do something clever with this.', 30); g.counter('Onions', 2, 5); g.stats.coins = 14; g.score(2500);
  g.say({ who: 'donkey', text: 'I have been waiting here for weeks and weeks, and let me tell you, nobody appreciates a good house-sitter these days.', dur: 30 }, { wait: false }); });

try {
  if (want('desk')) {
    const a = await open();
    assert.match(await a.textContent('#play'), /Once upon a time/);
    await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close');
    // settings and remapping
    await a.click('#settings'); await a.click('[data-tab=Picture]'); await a.fill('#o-shake', '0');
    await a.click('[data-tab=Sound]'); await a.fill('#o-voice', '0.5'); await a.click('#o-captions');
    await a.click('[data-tab=Controls]'); await a.click('[data-bind=use]'); await a.keyboard.press('KeyU');
    assert.match(await a.textContent('[data-bind=use]'), /U/);
    await a.keyboard.press('Escape'); await wait(a, () => !document.querySelector('dialog[open]'));
    await a.click('#help'); await wait(a, () => document.querySelector('#credits pre')); await a.click('#dlg-help .close');

    await a.click('#play'); await screen(a, 'play'); await mode(a, 'free');
    await wait(a, () => document.getElementById('hud').dataset.net === 'live');
    assert.equal(await ev(a, () => __S2__.V.settings.shake), 0);
    const p0 = await pos(a); await a.keyboard.down('KeyW'); await moved(a, p0, 1); await a.waitForSelector('.prompt:not([hidden])'); await a.keyboard.up('KeyW');
    await a.waitForSelector('.prompt:not([hidden])'); assert.equal(await a.textContent('.prompt kbd'), 'U');
    await a.waitForTimeout(250); await a.keyboard.press('KeyU'); await mode(a, 'choose');
    await a.waitForTimeout(350); await a.click('.choices button:nth-of-type(2)');
    await mode(a, 'cine'); await a.waitForSelector('.sub:not([hidden])'); assert.equal(await a.textContent('.sub b'), 'Donkey');
    await a.keyboard.press('Escape'); await screen(a, 'paused');
    const t0 = await ev(a, () => __S2__.g.clock); await a.waitForTimeout(300); assert.equal(await ev(a, () => __S2__.g.clock), t0, 'paused');
    await a.click('#recap'); assert.match(await a.textContent('#recapbody'), /practice meadow/); await a.click('#dlg-recap .close');
    await a.click('#resume'); await screen(a, 'play');
    await a.click('.skip'); await mode(a, 'timing'); await armed(a); await a.keyboard.press('Space');
    await mode(a, 'fight'); assert.equal(await ev(a, () => __S2__.g.vars.pick), 1);
    await wait(a, () => __S2__.g.play.foes.length > 0);
    await ev(a, () => { const g = __S2__.g, f = g.play.foes[0]; g.player.place([f.pos[0], 0, f.pos[2] - 1.5]); });
    // An early press earns half marks; top up the flair so the rating is certain.
    await ev(a, () => { for (let i = 0; i < 4; i++) __S2__.g.feat(1); });
    for (let i = 0; i < 40 && await ev(a, () => __S2__.g.play.foes.length > 0); i++) { await a.keyboard.press('KeyJ'); await a.waitForTimeout(250); }
    await screen(a, 'result'); assert.equal(await a.getAttribute('#result', 'data-kind'), 'won'); assert.equal(await a.getAttribute('#result', 'data-stars'), '3');
    await a.waitForTimeout(600); await a.click('#next'); await wait(a, () => document.getElementById('hud').dataset.at === '1.0');
    // failure and retry
    await ev(a, () => { __S2__.g.fail('Tripped over an onion.'); }); await screen(a, 'result'); assert.match(await a.textContent('#rtext'), /onion/);
    await a.waitForTimeout(600); await a.click('#retry'); await screen(a, 'play'); await mode(a, 'free');
    await a.click('#pause'); await a.click('#quit'); await screen(a, 'title');
    assert.match(await a.textContent('#play'), /Continue/);
    await a.click('#labs-open'); await a.waitForSelector('#labs-rows li'); await a.click('#labs-close');
    // chapter and scene selection
    await a.click('#chapters'); assert.match(await a.textContent('#chlist li:first-child .st'), /★★★/);
    await a.click('[data-tab=potion]'); await a.click('#chlist li:nth-child(2) .more'); await a.click('#chlist li:nth-child(2) [data-scene="1"]');
    await wait(a, () => document.getElementById('hud').dataset.at === '11.1');
    await a.context().close();
    console.log('desk: settings, remapping, keyboard, choices, pause, recap, brawl, results, leaderboard, scene select OK');
  }

  if (want('save')) {
    const a = await open();
    await a.click('#play'); await mode(a, 'free');
    await ev(a, () => { const g = __S2__.g; g.vars.keep = { deep: [1, 2] }; g.memo.met = true; g.score(321); g.next(); });
    await wait(a, () => document.getElementById('hud').dataset.at === '0.1');
    await a.reload(); await screen(a, 'title');
    assert.equal(await a.getAttribute('#play', 'data-at'), '0.1'); assert.match(await a.textContent('#playsub'), /scene 2/);
    await a.click('#play'); await mode(a, 'fight');
    assert.deepEqual(await ev(a, () => [__S2__.g.vars.keep, __S2__.g.memo.met, __S2__.g.stats.score, __S2__.run.full]), [{ deep: [1, 2] }, true, 321, 1]);
    await a.context().close();
    const o = await open(desk, { offline: true });
    await o.click('#play'); await mode(o, 'free'); await ev(o, () => __S2__.g.next()); await mode(o, 'fight');
    await wait(o, () => document.getElementById('hud').dataset.net === 'off');
    await o.reload(); await screen(o, 'title'); assert.equal(await o.getAttribute('#play', 'data-at'), '0.1');
    await o.click('#settings'); o.once('dialog', d => d.accept()); await o.click('#erase');
    await wait(o, () => document.getElementById('play').dataset.at === '');
    await o.reload(); await screen(o, 'title'); assert.equal(await o.getAttribute('#play', 'data-at'), '');
    await o.context().close();
    console.log('save: resume after reload online and offline, erase OK');
  }

  if (want('live')) {
    const a = await open(), b = await open(phone);
    await a.click('#play'); await b.tap('#play');
    await wait(a, () => document.getElementById('hud').dataset.near === '1'); await wait(b, () => document.getElementById('hud').dataset.near === '1');
    assert.notEqual(await ev(a, () => [...__S2__.g.peers.values()][0].char), 'shrek');
    await ev(b, () => __S2__.g.player.place([6, 0, 3]));
    await wait(a, () => { const q = [...__S2__.g.peers.values()][0].pos; return Math.abs(q[0] - 6) < 0.3 && Math.abs(q[2] - 3) < 0.3; });
    await b.tap('.cheer'); await wait(a, () => /cheers you on/.test(document.querySelector('.feed').textContent));
    await a.keyboard.press('KeyT'); await wait(b, () => __S2__.coop.feed.some(f => /waves/.test(f.text)));
    assert.deepEqual(await strays(a), []); assert.deepEqual(await strays(b), []);
    for (const p of [a, b]) { await ev(p, () => __S2__.g.next()); await wait(p, () => __S2__.g.play.foes.length > 0); }
    await wait(a, () => __S2__.coop.here() === 1);
    await ev(a, () => { const g = __S2__.g, f = g.play.foes[0]; g.play.damage(f, f.maxHp / 2, g.player); });
    await wait(b, () => { const f = __S2__.g.play.foes[0]; return f && f.hp < f.maxHp; });
    // rescue
    await ev(b, () => { const g = __S2__.g; g.play.knockOut(g.player, g.play.foes[0]); });
    await wait(a, () => document.querySelector('.peers li.down'));
    await a.keyboard.press('KeyG'); await wait(b, () => __S2__.g.player.alive);
    for (let i = 0; i < 8; i++) { await ev(a, () => __S2__.link.deed(6)); await a.waitForTimeout(200); }
    await wait(b, () => __S2__.coop.dustLeft > 0 && document.querySelector('.cheerbar.dust'));
    // join a friend elsewhere
    await ev(b, () => { __S2__.begin(5, 1); }); await wait(a, () => __S2__.coop.peers[0]?.ch === 5);
    await a.click('#pause'); await a.click('.join'); await wait(a, () => document.getElementById('hud').dataset.at === '5.1');
    await wait(a, () => document.getElementById('hud').dataset.near === '1');
    // shared rumble
    await ev(a, () => { __S2__.rumble(0); }); await ev(b, () => { __S2__.rumble(3); });
    for (const p of [a, b]) await wait(p, () => __S2__.run?.rumble?.shared && __S2__.run.rumble.slots.length > 0);
    assert.equal(await ev(a, () => __S2__.run.rumble.round), await ev(b, () => __S2__.run.rumble.round));
    await ev(a, () => { const g = __S2__.g; g.play.damage(__S2__.run.rumble.slots[0].a, 500, g.player); });
    await wait(b, () => __S2__.run.rumble.slots[0].out);
    await b.context().close(); await wait(a, () => document.getElementById('hud').dataset.peers === '0');
    await a.context().close();
    console.log('live: presence, cheers, emotes, shared blows, rescue, Fairy Dust, joining and shared rumble OK');
  }

  if (want('touch')) {
    const m = await open(phone, { offline: true });
    const cdp = await m.context().newCDPSession(m);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const mid = async (sel, id = 1) => { const b = await m.locator(sel).boundingBox(); assert.ok(b.width >= 43.5 && b.height >= 43.5, sel); return [b.x + b.width / 2, b.y + b.height / 2, id]; };
    await m.tap('#chapters'); await m.waitForSelector('#dlg-chapters[open]'); await m.waitForTimeout(250);
    await touch('touchStart', [150, 650]); for (let y = 640; y > 250; y -= 20) await touch('touchMove', [150, y]); await touch('touchEnd');
    await wait(m, () => document.querySelector('#dlg-chapters .scroll').scrollTop > 50);
    assert.equal(await ev(m, () => __S2__.screen), 'title', 'scrolling starts nothing');
    await m.waitForTimeout(1200); await m.tap('#dlg-chapters .close'); await wait(m, () => !document.querySelector('dialog[open]'));
    await m.tap('#play'); await mode(m, 'free'); await m.waitForSelector('#touch:not([hidden])');
    const p0 = await pos(m);
    await touch('touchStart', [90, 700]); await touch('touchMove', [90, 680]); await touch('touchMove', [90, 650]);
    await moved(m, p0, 0.5);
    const jump = await mid('[data-a=jump]');
    await touch('touchStart', [90, 650], jump);
    await wait(m, () => __S2__.g.input.y > 0.5 && __S2__.g.input.down.jump);
    await touch('touchEnd'); await wait(m, () => __S2__.g.input.y === 0 && !__S2__.g.input.down.jump);
    const y0 = await ev(m, () => __S2__.g.cam.yaw);
    await touch('touchStart', [300, 400]); for (let x = 290; x > 200; x -= 15) await touch('touchMove', [x, 400]); await touch('touchEnd');
    await wait(m, y => Math.abs(__S2__.g.cam.yaw - y) > 0.2, y0);
    await touch('touchStart', [90, 700]); await touch('touchMove', [130, 660]); await touch('touchCancel');
    await wait(m, () => __S2__.g.input.x === 0 && !document.querySelector('.stick.on'));
    assert.equal(await ev(m, () => visualViewport.scale), 1);
    await toGoal(m); await m.waitForSelector('.prompt:not([hidden])'); await m.waitForTimeout(250);
    await m.tap('[data-a=use]'); await mode(m, 'choose'); await m.waitForTimeout(350); await m.tap('.choices button');
    await mode(m, 'cine'); await m.tap('.skip'); await mode(m, 'timing'); await armed(m);
    await m.tap('[data-a=jump]'); await mode(m, 'fight');
    await wait(m, () => __S2__.g.play.foes.length > 0);
    await ev(m, () => { const g = __S2__.g, f = g.play.foes[0]; g.player.place([f.pos[0], 0, f.pos[2] - 1.5]); });
    for (let i = 0; i < 12 && await ev(m, () => __S2__.g.play.foes[0]?.hp === __S2__.g.play.foes[0]?.maxHp); i++) { await m.tap('[data-a=act]'); await m.waitForTimeout(300); }
    assert.ok(await ev(m, () => !__S2__.g.play.foes[0] || __S2__.g.play.foes[0].hp < __S2__.g.play.foes[0].maxHp), 'touch attack lands');
    await m.tap('#pause svg'); await screen(m, 'paused');
    await m.tap('#settings2'); await m.tap('#o-hints'); assert.equal(await ev(m, () => __S2__.settings.hints), false);
    await m.tap('#dlg-settings .close'); await m.tap('#resume'); await screen(m, 'play');
    await m.context().close();
    console.log('touch: scrolling, simultaneous stick and jump, look, cancel, choices, attack, pause OK');
  }

  if (want('layout')) {
    for (const [w, h, t] of [[1280, 720, 0], [1920, 1080, 0], [390, 844, 1], [844, 390, 1], [820, 1180, 1], [1180, 820, 1], [360, 640, 1]]) {
      const p = await open({ viewport: { width: w, height: h }, hasTouch: !!t, isMobile: !!t }, { offline: true });
      const fits = async sel => { for (const b of await p.locator(sel).all()) { if (!await b.isVisible()) continue; const r = await b.boundingBox(); assert.ok(r.x >= -1 && r.x + r.width <= w + 1 && r.height >= 43.5, `${sel} at ${w}x${h}`); } };
      await fits('#title .menu button');
      const r = await p.locator('#play').boundingBox(); assert.ok(r.y + r.height <= h, `play visible at ${w}x${h}`);
      await ev(p, () => { __S2__.begin(0, 0); }); await mode(p, 'free'); await crowd(p); await p.waitForTimeout(600);
      assert.deepEqual(await strays(p), [], `${w}x${h}`);
      await ev(p, () => { __S2__.g.hush(); __S2__.g.choose(['Take the left path through the woods', 'Cross the old bridge', 'Ask the donkey']); }); await mode(p, 'choose'); await p.waitForTimeout(100);
      assert.deepEqual(await strays(p), [], `choices ${w}x${h}`);
      await ev(p, () => __S2__.g.next()); await mode(p, 'fight'); await p.waitForTimeout(300);
      assert.deepEqual(await strays(p), [], `fight ${w}x${h}`);
      await ev(p, () => { __S2__.g.say({ who: 'donkey', text: 'Hold on now, nobody told me there would be this many of them waiting for us out here!', dur: 30 }, { wait: false }); });
      await p.waitForTimeout(100); assert.deepEqual(await strays(p), [], `fight talk ${w}x${h}`);
      if (t) for (const b of await p.locator('#touch button').all()) { const q = await b.boundingBox(); assert.ok(q.x >= 0 && q.y >= 0 && q.x + q.width <= w && q.y + q.height <= h, `pad at ${w}x${h}`); }
      await ev(p, () => __S2__.pause()); await p.waitForTimeout(300); await fits('#pausemenu button'); await ev(p, () => __S2__.resume());
      await win(p); await screen(p, 'result'); await p.waitForTimeout(300); await fits('#result button');
      await p.context().close();
    }
    console.log('layout: seven screen shapes keep text at the edges OK');
  }

  if (want('webkit')) {
    let wk; try { wk = await webkit.launch(); } catch { console.log('webkit: skipped, not installed'); }
    if (wk) {
      for (const dev of ['iPhone 13', 'iPad (gen 7) landscape']) {
        const p = await open({ ...devices[dev], deviceScaleFactor: 1 }, { b: wk, offline: true });
        await p.tap('#settings'); await p.tap('[data-tab=Sound]'); await p.tap('#o-subtitles'); await p.tap('#dlg-settings .close');
        await p.tap('#play'); await mode(p, 'free'); await p.waitForSelector('#touch:not([hidden])');
        await toGoal(p); await p.waitForSelector('.prompt:not([hidden])'); await p.waitForTimeout(250); await p.tap('.prompt');
        await mode(p, 'choose'); await p.waitForTimeout(350); await p.tap('.choices button'); await mode(p, 'cine');
        await p.waitForSelector('.sub:not([hidden])'); await p.tap('.skip'); await mode(p, 'timing'); await armed(p); await p.tap('[data-a=jump]');
        await mode(p, 'fight'); await wait(p, () => __S2__.g.play.foes.length > 0); await win(p); await screen(p, 'result');
        await p.reload(); await screen(p, 'title'); assert.equal(await p.getAttribute('#play', 'data-at'), '1.0');
        await p.context().close();
      }
      await wk.close(); console.log('webkit: iPhone and iPad OK');
    }
  }

  if (want('voice')) {
    const a = await open(desk, { offline: true, query: '?nolock&q=min&solo' });
    await a.click('#play'); await screen(a, 'play');
    await wait(a, () => __S2__.audio.debug().stats.lines > 0 && __S2__.g.line?.words?.length > 0, null, 90000);
    assert.ok(await ev(a, () => __S2__.voiced(__S2__.g)), 'the line is voiced');
    // Sound really leaves the voice bus.
    await ev(a, () => { const D = __S2__.audio.debug(), m = D.ctx.createAnalyser(); D.N.voiceVol.connect(m); window.__meter = m; });
    await wait(a, () => { const d = new Float32Array(2048); __meter.getFloatTimeDomainData(d); return d.some(v => Math.abs(v) > 0.01); });
    await a.waitForSelector('.sub:not([hidden])');
    // The score and effects play alongside.
    await wait(a, () => !!__S2__.audio.beat());
    await ev(a, () => { const D = __S2__.audio.debug(), m = D.ctx.createAnalyser(); D.N.musicVol.connect(m); window.__score = m; window.__sfx0 = D.stats.sounds; __S2__.g.sound('door_creak'); });
    await wait(a, () => { const d = new Float32Array(2048); __score.getFloatTimeDomainData(d); return d.some(v => Math.abs(v) > 0.002); });
    await wait(a, () => __S2__.audio.debug().stats.sounds > __sfx0);
    await a.keyboard.press('Escape'); await screen(a, 'paused'); assert.ok(await ev(a, () => __S2__.audio.debug().paused));
    await a.click('#settings2'); await a.click('[data-tab=Sound]'); await a.click('#o-subtitles'); await a.click('#dlg-settings .close');
    await a.click('#resume'); await screen(a, 'play');
    await wait(a, () => __S2__.g.line && document.querySelector('.sub').hidden);
    await a.context().close();
    console.log('voice: recorded dialogue, score and effects play; dialogue pauses and honours the subtitle setting OK');
  }

  if (want('capture')) {
    const c = await open(desk, { query: '?trailer=1&q=min', at: null });
    await wait(c, () => window.__TRAILER__?.ready);
    const go = () => ev(c, async () => { const T = __TRAILER__; await T.load('trial', 0); await T.step(1 / 30, 30, true); await T.step(1 / 30); return { p: T.app.g.player.pos, s: T.state(), cues: T.cues().length }; });
    const x = await go(), y = await go(); assert.deepEqual(x.p, y.p); assert.equal(x.s.state, 'play'); assert.deepEqual(x.s.faults, []);
    await c.context().close(); console.log('capture: deterministic OK');
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
