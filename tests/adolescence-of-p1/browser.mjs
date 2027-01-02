// Real keyboard, mouse and multi-touch input, saved progress, voices, two live profiles,
// leaderboard, offline play and deterministic capture.
// Needs an empty serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { screen, wait, ev, mode, go, talkOn, near, finish, pos, moved, answer, steady, calm } from './drive.mjs';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.P1_URL ?? 'http://localhost:8766/games/adolescence-of-p1/';
const only = process.env.ONLY;
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.env.GL_ARGS?.split(' ') ?? [])] });
const errors = [];
const desk = { viewport: { width: 1280, height: 720 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };

// Most flows step through dialogue by hand with voices off; the voice flow covers the defaults.
async function open(opts = desk, { offline = false, query = '?debug&q=min&voice=0', manual = true } = {}) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  if (manual) await ctx.addInitScript(() => { if (!localStorage.getItem('adolescence-of-p1.prefs-v1')) localStorage.setItem('adolescence-of-p1.prefs-v1', JSON.stringify({ autoText: false })); });
  p.setDefaultTimeout(60000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/Failed to load resource|WebSocket|GPU stall|GL Driver|Automatic fallback|AudioContext/.test(m.text())) errors.push(m.text()); });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query);
  if (!query.includes('trailer')) { await screen(p, 'title'); await wait(p, () => window.P1); }
  return p;
}
const hold = async (p, k, fn, arg) => { await p.keyboard.down(k); await wait(p, fn, arg); await p.keyboard.up(k); };
const want = k => !only || only.split(',').includes(k);
const line = p => ev(p, () => P1.game.line?.t);
const nextLine = async p => { const l = await line(p); await wait(p, () => P1.game.lineT > 0.2); await ev(p, () => P1.hud.finishLine()); await p.keyboard.press('KeyE'); await wait(p, l => P1.game.line?.t !== l, l); };

try {
  if (want('desk')) {
    const a = await open();
    assert.equal(await ev(a, () => !!P1.sound.syn), false, 'no audio before a gesture');
    await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close');
    await a.click('#settings');
    await a.fill('#o-shake', '0');
    await a.click('#k-signal'); await a.keyboard.press('KeyH'); assert.match(await a.textContent('#k-signal'), /H/);
    await a.selectOption('#o-quality', 'low'); assert.equal(await a.getAttribute('#scene', 'data-quality'), 'min'); // ?q= pins it
    await a.keyboard.press('Escape'); await wait(a, () => !document.querySelector('dialog[open]'));

    await a.click('#play'); await mode(a, 'say');
    assert.equal(await ev(a, () => P1.view.opt.shake), 0);
    await wait(a, () => P1.sound.syn?.c.state === 'running' && P1.sound.syn.moodName === 'hum');
    await wait(a, () => document.getElementById('said').textContent.length > 0 && P1.game.lineT > 0.2);
    // first press completes the line, the second moves on
    const first = await line(a);
    await a.keyboard.press('KeyE'); await wait(a, () => P1.hud.n === P1.game.line.t.length);
    await a.keyboard.press('KeyE'); await wait(a, f => P1.game.line?.t !== f, first);
    await wait(a, () => P1.game.lineT > 0.2); await a.click('#line'); await wait(a, () => P1.hud.n === P1.game.line.t.length);
    await a.click('#next'); await wait(a, () => P1.game.line?.w === 'billy');
    await hold(a, 'Tab', () => P1.game.mode === 'walk'); await mode(a, 'walk');
    assert.match(await a.textContent('#goal'), /stopped the computer/);

    const at = await pos(a); await a.keyboard.down('KeyW'); await moved(a, at); await a.keyboard.up('KeyW');
    await hold(a, 'ShiftLeft', () => P1.input.down('run'));
    const yaw = await ev(a, () => P1.view.yaw);
    await a.mouse.move(600, 300); await a.mouse.down(); await a.mouse.move(700, 300, { steps: 5 }); await a.mouse.up();
    await wait(a, y => P1.view.yaw < y - 0.2, yaw);
    await hold(a, 'KeyQ', y => P1.view.yaw > y, yaw - 0.3);
    await near(a, 'see'); await a.click('#prompt'); await wait(a, () => P1.save.seen === 1);
    await talkOn(a, 'walk');
    await near(a, 'need'); await a.keyboard.press('KeyE'); await mode(a, 'say'); await talkOn(a, 'walk');
    await near(a, 'go'); await a.keyboard.press('KeyE'); await wait(a, () => !P1.game.walk);
    await talkOn(a, 'play');

    // tumbler
    await steady(a); await wait(a, () => P1.game.chal.lock <= 0);
    await a.keyboard.press('Space'); await wait(a, () => P1.game.chal.i === 1);
    for (const n of [2, 3]) { await wait(a, () => P1.game.chal.lock <= 0); await a.mouse.click(640, 360); await wait(a, n => !P1.game.chal || P1.game.chal.i === n, n); }
    await wait(a, () => !P1.game.chal && !P1.board.on);

    // console, failure and retry
    await go(a, '1.3', 'console'); await wait(a, () => P1.game.chal.jobs.length);
    let r = await answer(a); await a.keyboard.press('Digit' + (r.i + 1)); await wait(a, () => P1.game.chal.done === 1);
    await wait(a, () => P1.game.chal.jobs.length); r = await answer(a); await a.mouse.click(...r.at); await wait(a, () => P1.game.chal.done === 2);
    await ev(a, () => P1.game.chal.lose('Test over'));
    await a.waitForSelector('#failed:not([hidden])'); assert.equal(await a.textContent('#why'), 'Test over');
    await a.click('#retry'); await mode(a, 'play'); assert.equal(await ev(a, () => P1.game.chal.done), 0);
    await a.keyboard.press('Escape'); await screen(a, 'paused');
    const frozen = await ev(a, () => P1.game.time); await a.waitForTimeout(300); assert.equal(await ev(a, () => P1.game.time), frozen);
    await a.click('#log'); assert.ok((await a.locator('#loglist p').count()) > 0); await a.click('#dlg-log [data-close]');
    await a.click('#skipg2'); await screen(a, 'play'); await wait(a, () => !P1.game.chal && !P1.board.on);

    // inside core memory
    await go(a, '17.1', 'core'); await calm(a);
    const x0 = await ev(a, () => P1.game.chal.p.x); await hold(a, 'KeyD', x => P1.game.chal.p.x > x + 2, x0);
    await a.keyboard.press('Space'); await wait(a, () => P1.game.chal.cool > 0);
    await ev(a, () => { const c = P1.game.chal; c.burst = 0; Object.assign(c.p, { x: c.nodes[0].x, z: c.nodes[0].z, vx: 0, vz: 0 }); });
    await hold(a, 'KeyE', () => P1.game.chal.claimed === 1);

    // the map
    await go(a, '6.3', 'net'); r = await answer(a); await a.mouse.click(...r.at); await wait(a, i => P1.game.chal.nodes[i].own, r.i);
    await a.keyboard.press('ArrowRight'); await a.keyboard.press('Space'); await wait(a, () => P1.game.chal.held === 3);

    // the other boards
    await go(a, '5.1', 'trace'); r = await answer(a); await a.mouse.click(...r.at); await wait(a, () => P1.game.chal.found === 1);
    await a.keyboard.press('ArrowRight'); await wait(a, i => P1.game.chal.cur !== i, r.i);
    await go(a, '24.2', 'switch'); await ev(a, () => { const l = P1.game.chal.lines[2]; l.warn = l.max = 30; });
    await a.mouse.click(...await ev(a, () => P1.board.center(2))); await wait(a, () => P1.game.chal.saved === 1);
    await go(a, '24.1', 'lattice'); await hold(a, 'KeyA', () => Math.abs(P1.game.chal.a) > 2.5);
    await a.mouse.move(...await ev(a, () => P1.board.pt(12, 0))); await a.mouse.down(); await wait(a, () => Math.abs(P1.game.chal.a) < 1.2); await a.mouse.up();
    await go(a, '4.1', 'beads'); await a.mouse.click(...await ev(a, () => P1.board.center(0))); await wait(a, () => P1.game.chal.b[0] === 1 && P1.game.chal.b.includes(2));

    // a scuffle
    await go(a, '27.1', 'brawl'); await calm(a);
    await a.mouse.click(640, 300); await wait(a, () => P1.game.chal.foes[0].hp < P1.game.chal.foes[0].max);
    await a.keyboard.press('Space'); await wait(a, () => P1.game.chal.cool > 0);

    // a choice
    await go(a, '13.1', 'ask'); await wait(a, () => P1.game.lineT > 0.4); await a.click('#opts-c button:nth-child(2)');
    await wait(a, () => P1.game.picks[0] === 2);

    // finishing a chapter, leaderboard, persistence
    await a.click('#pause'); await a.click('#quit'); await screen(a, 'title');
    await a.click('#chapters'); assert.equal(await a.locator('#chlist button').count(), 38);
    await a.click('#chlist [data-ch="21"]'); await wait(a, () => P1.game?.ci === 21 && !P1.busy);
    await finish(a); await a.click('#go'); await wait(a, () => P1.game.ci === 22 && !P1.busy);
    await a.click('#pause'); await a.click('#quit'); await screen(a, 'title');
    await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close');
    await a.reload(); await screen(a, 'title');
    assert.equal(await a.textContent('#playt'), 'Continue'); assert.match(await a.textContent('#record'), /Chapter 23 · 1\/38/);
    await go(a, '38.2'); await finish(a); assert.equal(await a.textContent('#go'), 'Finish');
    await a.click('#go'); await screen(a, 'title');
    await a.context().close();
    console.log('desktop: audio, settings, remap, dialogue, movement, mouse, every challenge, pause, chapters, leaderboard, persistence OK');
  }

  if (want('resume')) {
    const r = await open(desk, { offline: true });
    const again = async () => { await r.reload(); await screen(r, 'title'); await wait(r, () => window.P1); assert.equal(await r.textContent('#playt'), 'Continue'); await r.click('#play'); await wait(r, () => !P1.busy && P1.game); };
    await r.click('#play'); await mode(r, 'say'); await nextLine(r);
    const second = await line(r);
    await again(); await mode(r, 'say');
    assert.equal(await line(r), second, 'resumes on the same line');
    assert.match(await ev(r, () => P1.game.log[0].t), /^Most things/, 'the recap remembers earlier lines');
    await talkOn(r, 'walk'); await near(r, 'need'); await r.keyboard.press('KeyE'); await mode(r, 'say'); await talkOn(r, 'walk');
    await again(); await mode(r, 'walk');
    assert.deepEqual(await ev(r, () => [P1.game.needed, P1.game.score]), [0, 100], 'finished objectives stay finished');
    await go(r, '18.2', 'ask'); await ev(r, () => { P1.game.score = 300; });
    await wait(r, () => P1.game.lineT > 0.4); await r.click('#opts-c button:nth-child(2)'); await mode(r, 'say');
    const said = await line(r);
    await r.click('#pause'); await r.click('#quit'); await screen(r, 'title');
    assert.match(await r.textContent('#plays'), /Chapter 18/);
    await ev(r, () => localStorage.removeItem('adolescence-of-p1.mark-v1'));
    await again(); await mode(r, 'say');
    assert.equal(await line(r), said, 'the shared save alone resumes inside a chosen branch');
    assert.deepEqual(await ev(r, () => [P1.game.picks[0], P1.game.score]), [2, 300]);
    await r.click('#pause'); await r.click('#restart'); await wait(r, () => !P1.busy && P1.game && !P1.game.picks.length && P1.game.mode === 'say');
    await r.context().close();
    console.log('resume: same line after reload, objectives, chosen branch, score, shared save, restart OK');
  }

  if (want('voice')) {
    const v = await open(desk, { offline: true, query: '?debug&q=min', manual: false });
    const packs = []; v.on('request', q => { const m = /assets\/voice\/ch(\d+)\.bin/.exec(q.url()); if (m) packs.push(m[1]); });
    const speaking = () => wait(v, () => P1.voice.speaking && P1.voice.pos > 0.3);
    await v.click('#play'); await mode(v, 'say'); await speaking();
    assert.deepEqual(packs, ['1'], 'only the chapter being played is fetched');
    assert.match(await v.textContent('#said'), /^Most things/);
    await wait(v, () => P1.voice.ducked);
    await v.keyboard.press('Escape'); await screen(v, 'paused');
    const held = await ev(v, () => P1.voice.pos); await v.waitForTimeout(400);
    assert.equal(await ev(v, () => P1.voice.pos), held); assert.equal(await ev(v, () => P1.voice.speaking), false);
    await v.click('#resume'); await wait(v, h => P1.voice.speaking && P1.voice.pos > h, held);
    await wait(v, () => P1.game.line?.t.startsWith('Across a hot')); await speaking();
    await v.click('#autov'); assert.equal(await ev(v, () => P1.prefs.autoText), false);
    const before = await ev(v, () => P1.voice.played);
    await v.click('#again'); await wait(v, b => P1.voice.played === b + 1, before);
    await v.keyboard.press('KeyF'); await wait(v, b => P1.voice.played === b + 2, before);
    assert.match(await line(v), /^Across a hot/, 'hearing a line again stays on it');
    await v.keyboard.press('KeyE'); await wait(v, () => P1.voice.cur?.l.w === 'billy' && P1.voice.mouth > 0.2);
    await v.click('#pause'); await v.click('#quit'); await screen(v, 'title'); await v.click('#play'); await mode(v, 'say');
    await speaking(); assert.equal(await ev(v, () => P1.voice.cur.l.w), 'billy');
    await hold(v, 'Tab', () => P1.game.mode === 'walk'); await wait(v, () => !P1.voice.cur);
    await near(v, 'see'); await v.keyboard.press('KeyE'); await speaking();

    // speech over play
    await go(v, '6.1', 'core'); await calm(v); await wait(v, () => P1.game.aside && P1.voice.speaking);
    assert.ok(await v.isVisible('#sub'));

    await go(v, '1.2'); await speaking();
    await v.click('#pause'); await v.click('#settings2');
    await v.fill('#o-voice', '0.5'); await wait(v, () => Math.abs(P1.sound.vox.gain.value - 0.5 * P1.T.voiceGain) < 0.02);
    await v.click('#o-subtitles'); await v.click('#dlg-settings [data-close]');
    await v.click('#resume'); await wait(v, () => document.getElementById('talk').classList.contains('mute'));
    await v.click('#pause'); await v.click('#settings2'); await v.fill('#o-voice', '0'); await v.click('#dlg-settings [data-close]'); await v.click('#resume');
    await wait(v, () => !P1.voice.cur && !document.getElementById('talk').classList.contains('mute'));
    assert.ok(await v.isVisible('#line'), 'text returns when voices are off');
    await v.context().close();

    const f = await open(desk, { offline: true, query: '?debug&q=min', manual: false });
    await f.route(/assets\/voice\//, q => q.fulfill({ status: 404, body: '' }));
    await f.click('#play'); await mode(f, 'say');
    await wait(f, () => P1.voice.state === 'failed' && !P1.game.line?.t.startsWith('Most things'));
    await f.context().close();
    console.log('voice: per-chapter loading, auto advance, pause, replay, resume, skip, speech over play, settings, fallback OK');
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
    await m.tap('#play'); await mode(m, 'say');
    await wait(m, () => document.getElementById('net').textContent === 'Offline');
    await wait(m, () => P1.game.lineT > 0.2); await ev(m, () => P1.hud.finishLine());
    const b = await m.locator('#line').boundingBox();
    await m.touchscreen.tap(b.x + 40, b.y + 10); await wait(m, () => !P1.game.line?.t.startsWith('Most things'));
    await touch('touchStart', await mid('#skip')); await mode(m, 'walk'); await touch('touchEnd');
    await m.waitForSelector('#touch:not([hidden])');

    // stick, button and look at once
    const at = await pos(m), use = await mid('#t-a'), yaw = await ev(m, () => P1.view.yaw);
    await touch('touchStart', [90, 700]); await touch('touchMove', [90, 670]); await touch('touchMove', [90, 640]);
    await touch('touchStart', [90, 640], use);
    await wait(m, () => P1.input.touch.y > 0.8 && P1.input.down('a') && P1.game.me.speed > 2);
    await touch('touchStart', [90, 640], use, [300, 400, 2]); await touch('touchMove', [90, 640], use, [260, 400, 2]); await touch('touchMove', [90, 640], use, [240, 400, 2]);
    await wait(m, y => P1.view.yaw > y + 0.1, yaw);
    await moved(m, at); await touch('touchEnd');
    await wait(m, () => P1.input.touch.y === 0 && !P1.input.touch.held.size);
    await touch('touchStart', [90, 700]); await touch('touchMove', [130, 660]); await touch('touchCancel');
    await wait(m, () => P1.input.touch.x === 0 && !document.getElementById('stick').classList.contains('on'));
    assert.equal(await ev(m, () => visualViewport.scale), 1);
    await near(m, 'need'); await m.tap('#t-a'); await wait(m, () => P1.game.mode !== 'walk');

    await go(m, '13.1', 'ask'); await wait(m, () => P1.game.lineT > 0.4); await m.tap('#opts-c button'); await wait(m, () => P1.game.picks[0] === 1);
    await go(m, '1.1', 'tumbler'); await steady(m); await wait(m, () => P1.game.chal.lock <= 0);
    await m.touchscreen.tap(195, 420); await wait(m, () => P1.game.chal.i === 1);
    await go(m, '5.1', 'trace'); let r = await answer(m); await m.touchscreen.tap(...r.at); await wait(m, () => P1.game.chal.found === 1);
    await go(m, '6.3', 'net'); r = await answer(m); await m.touchscreen.tap(...r.at); await wait(m, i => P1.game.chal.work === i || P1.game.chal.nodes[i].own, r.i);
    await go(m, '24.1', 'lattice'); const lp = await ev(m, () => P1.board.pt(-11, 0));
    await touch('touchStart', lp); await wait(m, () => Math.abs(P1.game.chal.a) > 2.4); await touch('touchEnd');

    await go(m, '17.1', 'core'); await calm(m);
    const x0 = await ev(m, () => P1.game.chal.p.x), burst = await mid('#t-b');
    await touch('touchStart', [100, 600]); await touch('touchMove', [130, 600]); await touch('touchMove', [160, 600]);
    await touch('touchStart', [160, 600], burst);
    await wait(m, x => P1.game.chal.p.x > x + 2 && P1.game.chal.cool > 0, x0); await touch('touchEnd');

    await go(m, '27.1', 'brawl'); await calm(m);
    await m.tap('#t-a'); await wait(m, () => P1.game.chal.foes[0].hp < P1.game.chal.foes[0].max);
    await m.tap('#t-b'); await wait(m, () => P1.game.chal.cool > 0);
    await m.setViewportSize({ width: 844, height: 390 }); await wait(m, () => P1.view.R.cw === 844);
    for (const id of ['#t-a', '#t-b', '#pause']) {
      const [x, y] = await mid(id);
      assert.ok(await ev(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`);
    }
    await m.tap('#pause svg'); await screen(m, 'paused');
    await m.tap('#settings2'); await m.tap('#o-invert'); assert.equal(await ev(m, () => P1.prefs.invert), true);
    await m.tap('#dlg-settings [data-close]'); await m.tap('#resume'); await screen(m, 'play');
    await finish(m); await m.waitForTimeout(400); assert.ok(await m.isHidden('#touch'));
    await m.tap('#endq'); await screen(m, 'title');

    // offline co-op
    await m.tap('#coop'); await wait(m, () => P1.coop?.S && !P1.busy);
    r = await answer(m); await m.touchscreen.tap(...r.at); await wait(m, () => P1.coop.score > 0);
    await m.context().close();
    console.log('touch: scrolling, taps, hold to skip, multi-touch, challenges, landscape, offline co-op OK');
  }

  if (want('live')) {
    const small = { viewport: { width: 800, height: 450 } };
    const p1 = await open(small), p2 = await open(small);
    await p1.click('#play'); await wait(p1, () => P1.link.live && !P1.busy);
    await p2.click('#play');
    for (const p of [p1, p2]) { await p.waitForSelector('#net:text("Live · 2 online")'); await wait(p, () => P1.view.peers.size === 1); }
    await talkOn(p2, 'walk'); await p2.keyboard.down('KeyW');
    await wait(p1, () => { const o = [...P1.view.peers.values()][0]; return Math.hypot(o.x - P1.game.me.x, o.z - P1.game.me.z) > 1; }); await p2.keyboard.up('KeyW');
    await p2.keyboard.press('KeyG'); await p1.waitForSelector('#feed:has-text("Over here")');
    // the hub credits at most three objectives per update
    for (let i = 1; i <= 4; i++) { await ev(p2, () => P1.link.charge(3)); await wait(p2, i => P1.link.world?.surges > 0 || P1.link.world?.charge >= i * 3, i); }
    await wait(p1, () => P1.game.surge > 0); await wait(p2, () => P1.game.surge > 0);

    await p1.click('#pause'); await p1.click('#quit'); await p1.click('#coop');
    await wait(p1, () => P1.coop?.S && !P1.coop.shared);
    await p2.click('#pause'); await p2.click('#quit'); await p2.click('#coop');
    for (const p of [p1, p2]) await wait(p, () => P1.coop?.shared && P1.coop.S && P1.view.space.peers.length === 1);
    assert.equal(await ev(p1, () => P1.coop.round), await ev(p2, () => P1.coop.round));
    await wait(p1, () => document.querySelectorAll('#crew li').length === 2);
    const r = await answer(p1); await p1.mouse.click(...r.at);
    await wait(p2, i => P1.coop.nodes[i].k > 0.1, r.i);
    await p2.mouse.click(...r.at);
    for (const p of [p1, p2]) await wait(p, i => P1.coop.nodes[i].own, r.i);
    assert.equal(await ev(p1, () => P1.link.world.seats.reduce((s, q) => s + q.score, 0)), 200);
    await p2.keyboard.press('Escape'); await screen(p2, 'paused');
    await wait(p1, () => !P1.coop.shared && P1.view.space.peers.length === 2);
    await p2.click('#resume'); await wait(p1, () => P1.coop.shared && P1.coop.S);
    await p2.context().close(); await wait(p1, () => !P1.coop.shared);
    await p1.context().close();
    console.log('live: presence, movement, signals, surge, shared map, handback OK');
  }

  if (want('text')) {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    const q = await open({ viewport: { width: 640, height: 360 } }, { query: '?debug&voice=0', offline: true });
    await q.click('#settings'); await q.selectOption('#o-quality', 'low');
    await wait(q, () => P1.view.R.tier === 'low' && P1.view.K && !P1.view.loading); await q.click('#dlg-settings [data-close]');
    await go(q, '28.1', 'net');
    await q.click('#pause'); await q.click('#settings2'); await q.selectOption('#o-quality', 'min');
    await wait(q, () => P1.view.R.tier === 'min' && P1.view.alt && !P1.busy);
    await q.click('#dlg-settings [data-close]'); await q.click('#resume');
    const r = await answer(q); await q.mouse.click(...r.at); await wait(q, () => P1.game.chal.work >= 0 || P1.game.chal.held > 1);
    await q.context().close();
    console.log('text entry and live quality switching OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => {
      const A = window.__TRAILER__, out = [];
      await A.scene({ id: '27.1', until: 'brawl', hud: true }); A.skip(2); A.step(1 / 60); out.push(A.state(), A.cues().map(c => c.name));
      await A.scene({ id: '6.2', at: 3 }); A.skip(2); A.step(1 / 60, 0.5); out.push(A.state(), A.cues().map(c => c.name));
      await A.scene({ id: '5.1', hud: true }); A.skip(1); A.step(); out.push(A.state());
      await A.coop({ hud: true }); A.skip(1); A.step(); out.push(A.state());
      return out;
    });
    const one = await shoot(), two = await shoot();
    assert.equal(one[0].chal, 'brawl:burke'); assert.equal(one[2].chal, 'core:atlanta'); assert.equal(one[4].chal, 'trace:billing'); assert.equal(one[5].mode, 'coop');
    assert.deepEqual(one, two); assert.deepEqual(net, []);
    assert.ok(await f.evaluate(async () => (await window.__TRAILER__.audio({ sec: 1, rate: 22050, moods: [[0, 'machine']], cues: [{ t: 0.1, name: 'boom' }] })).length > 40000));
    if (!process.env.NOVOICE) assert.ok(await f.evaluate(async () => {
      const A = window.__TRAILER__; await A.scene({ id: '1.1', line: 'Get Josephson', hud: true });
      const l = await A.line(1, 'Get Josephson'); A.step(1 / 60);
      const pcm = atob(await A.audio({ sec: 1, rate: 22050, voices: [{ t: 0, ch: 1, text: 'Get Josephson' }] }));
      let loud = 0; for (let i = 1; i < pcm.length; i += 2) { const b = pcm.charCodeAt(i); if (b > 8 && b < 248) loud++; }
      return l.sec > 0.5 && l.who === 'billy' && loud > 100;
    }), 'trailer mixes voices');
    console.log('capture: deterministic and offline OK');
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
