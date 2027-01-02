// Real keyboard, mouse and multi-touch input, voices, two live profiles, resuming,
// layout, offline play and deterministic capture.
// Needs serve-realtime, CHROME and playwright-core. DC_URL picks another address, ONLY picks sections.
// WEBKIT=1 runs the iPhone and iPad checks in Safari's engine.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const req = createRequire(import.meta.url);
let pw; for (const p of ['playwright-core', '/tmp/pw/node_modules/playwright-core']) { try { pw = req(p); break; } catch { /* next */ } }
const { chromium, webkit, devices } = pw;
const url = process.env.DC_URL ?? 'http://localhost:8766/games/dark-city/';
const WK = process.env.WEBKIT, only = process.env.ONLY ?? (WK ? 'safari' : null), smoke = !!process.env.DC_SMOKE;
const browser = WK ? await webkit.launch(WK === '1' ? {} : { executablePath: WK })
  : await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.env.GL_ARGS?.split(' ') ?? [])] });
const errors = [];
const desk = { viewport: { width: 1280, height: 720 } }, small = { viewport: { width: 800, height: 450 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };

const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const T0 = Date.now(), trace = (...a) => process.env.TRACE && console.log(((Date.now() - T0) / 1000).toFixed(1), ...a);
// On a timeout, say where the game was.
const wait = (p, fn, arg) => p.waitForFunction(fn, arg).catch(async e => {
  const at = await p.evaluate(() => { const g = window.DC?.game; return JSON.stringify({ ...document.body.dataset, goal: g?.goal, t: g?.time, me: g?.me?.p, link: window.DC?.link.status, line: g?.line?.l.text }); }).catch(() => '');
  throw new Error(`${e.message}\nwaiting for ${fn}\n${at}\n${errors.join('\n')}`);
});
const ev = (p, fn, arg) => p.evaluate(fn, arg);
const want = k => (only ? only.split(',').includes(k) : k !== 'safari');
async function open(opts = desk, { offline = false, query = '?q=min' } = {}) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  p.setDefaultTimeout(60000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query);
  if (!query.includes('trailer')) { await screen(p, 'title'); await wait(p, () => window.DC); }
  return p;
}
const playing = (p, ch = '', si = -1) => wait(p, ([ch, si]) => DC.screen === 'play' && DC.stage.g === DC.game && DC.game.time > 0 && (!ch || DC.game.chapter.id === ch) && (si < 0 || DC.game.si === si), [ch, si]);
// Starts at the first beat of a kind (or with matching goal) in a scene.
const go = async (p, ch, si = 0, to = '') => {
  const bi = await ev(p, ([ch, si, to]) => {
    const i = DC.CHAPTERS.findIndex(c => c.id === ch), beats = DC.STORY[ch].scenes[si].beats;
    const bi = typeof to === 'number' ? to : to ? (beats.some(b => b.k === to) ? beats.findIndex(b => b.k === to) : beats.findIndex(b => b.goal?.includes(to))) : 0;
    if (bi < 0) throw new Error(`no ${to} in ${ch}`);
    DC.launch(i, si, bi); return bi;
  }, [ch, si, to]);
  await playing(p, ch, si); trace(ch, si, to); return bi;
};
const past = (p, bi) => wait(p, bi => DC.game.bi > bi || DC.game.task?.after, bi);
const toItem = p => ev(p, () => { const g = DC.game, t = g.task, it = t.items.find(i => t.open(i) && !i.opt && !i.hidden); const q = t.spot(it); g.me.place(q); g.world.collide(g.me.p); g.settle(g.me); return it.i; });
const finish = p => ev(p, () => { const g = DC.game; g.si = g.chapter.scenes.length - 1; g.task = null; g.leaving = 0.5; });
const pos = p => ev(p, () => [DC.game.me.p[0], DC.game.me.p[2]]);
const moved = (p, [x, z], d = 0.6) => wait(p, ([x, z, d]) => Math.hypot(DC.game.me.p[0] - x, DC.game.me.p[2] - z) > d, [x, z, d]);
const hold = async (p, key, fn, arg) => { await p.keyboard.down(key); await wait(p, fn, arg); await p.keyboard.up(key); };

const layout = p => ev(p, () => {
  const W = innerWidth, H = innerHeight, hud = document.getElementById('hud'), bad = [];
  const core = [W * 0.36, H * 0.38, W * 0.64, H * 0.62];
  const seen = e => !!e && (e.checkVisibility ? e.checkVisibility({ opacityProperty: true, visibilityProperty: true, checkOpacity: true }) : e.getClientRects().length > 0);
  const walk = document.createTreeWalker(hud, NodeFilter.SHOW_TEXT), range = document.createRange();
  for (let n; (n = walk.nextNode());) {
    if (!n.data.trim() || !seen(n.parentElement)) continue;
    range.selectNodeContents(n);
    for (const r of range.getClientRects()) {
      if (r.right > core[0] && r.left < core[2] && r.bottom > core[1] && r.top < core[3]) { bad.push('middle: ' + n.data.slice(0, 40)); break; }
      if (r.left < -1 || r.right > W + 1 || r.top < -1 || r.bottom > H + 1) { bad.push('offscreen: ' + n.data.slice(0, 40)); break; }
    }
  }
  for (const b of hud.querySelectorAll('button')) {
    if (!seen(b)) continue;
    const r = b.getBoundingClientRect();
    if (!b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))) bad.push('covered: ' + (b.id || b.textContent.slice(0, 30)));
  }
  const boxes = ['tl', 'tr', 'dock', 'pads', 'talkbar', 'choice'].map(id => document.getElementById(id)).filter(seen).map(e => [e.id, (['dock', 'tl', 'tr'].includes(e.id) ? [...e.children].filter(seen) : [e]).map(k => k.getBoundingClientRect()).filter(r => r.height && r.width)]);
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++)
    if (boxes[i][1].some(a => boxes[j][1].some(b => a.left < b.right - 2 && b.left < a.right - 2 && a.top < b.bottom - 2 && b.top < a.bottom - 2))) bad.push(`overlap: ${boxes[i][0]} ${boxes[j][0]}`);
  return bad;
});

try {
  if (want('desk')) {
    const a = await open();
    assert.equal(await ev(a, () => !!DC.voices.ctx), false, 'no audio before a gesture');
    if (!smoke) { await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close'); }
    await a.click('#settings'); await a.fill('#o-shake', '0'); await a.fill('#o-voice', '0.8');
    await a.keyboard.press('Escape'); await wait(a, () => !document.querySelector('dialog[open]'));
    await a.click('#m-solo'); await a.click('#play'); await playing(a, 'waking', 0);
    await wait(a, () => document.getElementById('net').textContent === 'Solo');
    assert.equal(await ev(a, () => DC.R.settings.shake), 0);
    await wait(a, () => DC.voices.ctx?.state === 'running');
    await a.click('#skip'); await playing(a, 'waking', 1);
    await wait(a, () => DC.voices.cur && DC.game.line?.voiced);
    await a.waitForSelector('#subs:not([hidden])');
    assert.ok(await ev(a, () => Math.abs(DC.game.line.dur - DC.voices.cur.clip.b.duration) < 0.3));
    await a.click('#skip'); await wait(a, () => DC.game.task?.b.k === 'tune' && !DC.voices.cur);
    for (let i = 0; i < 40 && await ev(a, () => DC.game.task?.b.k === 'tune'); i++) { await a.keyboard.press('KeyF'); await a.waitForTimeout(60); }
    await wait(a, () => DC.game.task?.b.k === 'find');
    await toItem(a); await a.waitForSelector('#prompt:not([hidden])');
    await a.keyboard.press('KeyE'); await wait(a, () => DC.game.task.count === 1);
    await wait(a, () => DC.game.line?.t > 0.4); await a.click('#next');
    await wait(a, () => !DC.game.task.sub);
    await a.keyboard.press('Tab'); await a.waitForSelector('#dlg-book[open] .entry'); await a.click('#dlg-book [data-close]');
    await screen(a, 'paused'); const frozen = await ev(a, () => DC.game.time); await a.waitForTimeout(300); assert.equal(await ev(a, () => DC.game.time), frozen);
    await a.keyboard.press('Escape'); await screen(a, 'play');

    let bi = await go(a, 'waking', 1, 'choose'); await a.waitForSelector('#opts-list button'); await wait(a, () => DC.game.task.t > 0.3);
    await a.keyboard.press('Digit1'); await wait(a, () => DC.game.flags.savedFish); await past(a, bi);
    await finish(a); await screen(a, 'result'); await a.click('#rgo'); await playing(a, 'lobby', 0);

    await go(a, 'inspector', 0, 'go');
    const p0 = await pos(a); await a.keyboard.down('KeyW'); await moved(a, p0); await a.keyboard.up('KeyW');
    const y0 = await ev(a, () => DC.game.cam.yaw);
    await a.mouse.move(600, 300); await a.mouse.down(); await a.mouse.move(700, 300, { steps: 5 }); await a.mouse.up();
    await wait(a, y => Math.abs(DC.game.cam.yaw - y) > 0.2, y0);

    // tuning by holding, shaping with the keys, resisting
    bi = await go(a, 'automat', 1, 'tune'); await hold(a, 'KeyF', bi => DC.game.bi > bi, bi);
    bi = await go(a, 'rooftops', 2, 'shape'); await wait(a, () => DC.game.tuner.target);
    await a.keyboard.down('KeyF'); await wait(a, () => DC.game.tuner.held); await hold(a, 'KeyW', bi => DC.game.bi > bi, bi); await a.keyboard.up('KeyF');
    await go(a, 'midnight', 1, 'oppose'); await ev(a, () => DC.game.fail('Test failure')); await a.waitForSelector('#failed:not([hidden])');
    await wait(a, () => !DC.game.failed && DC.game.fails === 1 && DC.stage.g === DC.game && DC.stage.sceneN === DC.game.sceneN);
    await hold(a, 'KeyF', () => DC.game.task.saved >= 1 || DC.game.task.b.k !== 'oppose');
    await go(a, 'council', 1, 'travel'); await hold(a, 'KeyW', () => DC.game.task.v > 3);
    await go(a, 'council', 0, 'watch'); await wait(a, () => DC.game.task.idle > 0.4); await a.keyboard.press('KeyE'); await wait(a, () => DC.game.task.sub);
    await go(a, 'billboard', 1, 'fight'); await a.mouse.click(640, 360); await wait(a, () => DC.game.tuner.will < 100);
    await go(a, 'precinct', 0, 'solve'); await a.waitForSelector('#opts-list button'); await wait(a, () => DC.game.task.wait > 0.3);
    await a.click('#opts-list button >> nth=0'); await wait(a, () => !DC.game.choice);

    await a.click('#pause'); await a.click('#tochapters'); await screen(a, 'select');
    assert.equal(await a.locator('#chaplist [data-ch]').count(), 29); assert.equal(await a.locator('#chaplist li.done').count(), 1);
    await a.click('#chaplist [data-ch="5"]'); await playing(a, 'precinct', 0);
    await go(a, 'dawn', 0); await finish(a); await a.click('#rgo'); await screen(a, 'ending');
    await a.click('#ehome'); await screen(a, 'title');
    if (!smoke) { await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close'); }
    await a.reload(); await screen(a, 'title');
    await wait(a, () => /2\/29 chapters/.test(document.getElementById('record').textContent));
    await a.context().close();
    console.log('desktop: audio, voices, settings, interaction, notebook, pause, choice, movement, tuning, shaping, retry, driving, watching, fighting, chapters, ending, saves OK');
  }

  if (want('resume')) {
    for (const offline of [false, true]) {
      const r = await open(small, { offline });
      assert.equal(await r.textContent('#playlabel'), 'Begin');
      await r.click('#play'); await playing(r, 'waking', 0);
      await ev(r, () => DC.game.skip()); await playing(r, 'waking', 1);
      for (let i = 0; i < 6 && await ev(r, () => DC.game.task?.b.k !== 'find'); i++) { await ev(r, () => DC.game.skip()); await r.waitForTimeout(100); }
      await wait(r, () => DC.game.task?.b.k === 'find'); const bi = await ev(r, () => DC.game.bi);
      await r.reload(); await screen(r, 'title'); await wait(r, () => document.getElementById('playlabel').textContent === 'Continue');
      await r.click('#play'); await playing(r, 'waking', 1);
      assert.deepEqual(await ev(r, () => [DC.game.bi, DC.game.task.b.k]), [bi, 'find']);
      await r.click('#pause'); assert.match(await r.textContent('#pnote'), /saved/); await r.click('#quit'); await screen(r, 'title');
      await r.context().close();
    }
    console.log('resume: autosave survives reload, online and offline OK');
  }

  if (want('touch')) {
    const m = await open(phone, { offline: true });
    const cdp = await m.context().newCDPSession(m);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const mid = async (sel, id = 1) => { await m.waitForSelector(sel); const b = await m.locator(sel).boundingBox(); assert.ok(b.width >= 44 && b.height >= 44, `${sel} ${b.width}x${b.height}`); return [b.x + b.width / 2, b.y + b.height / 2, id]; };
    const tap = async sel => { await touch('touchStart', await mid(sel)); await touch('touchEnd'); };
    await m.tap('#help'); await m.waitForSelector('#dlg-help[open]');
    await touch('touchStart', [195, 650]); for (let y = 640; y > 250; y -= 20) await touch('touchMove', [195, y]); await m.waitForTimeout(200); await touch('touchEnd');
    await wait(m, () => document.querySelector('#dlg-help .scroll').scrollTop > 50);
    await m.tap('#dlg-help [data-close]');
    await m.tap('#play'); await playing(m, 'waking', 0);
    await wait(m, () => document.getElementById('net').textContent === 'Offline');
    assert.ok(await m.isHidden('#touch'));

    await go(m, 'inspector', 0, 'go');
    const btn = await mid('#t-tune', 1), p0 = await pos(m);
    await touch('touchStart', [90, 700]); await touch('touchMove', [90, 680]); await touch('touchMove', [90, 650]);
    await touch('touchStart', [90, 650], btn);
    await moved(m, p0); await wait(m, () => DC.input.held.has('tune') && DC.game.tuner.focus > 0.3);
    await touch('touchEnd'); await wait(m, () => DC.input.stick.y === 0 && !DC.input.held.size);
    await touch('touchStart', [90, 700]); await touch('touchMove', [120, 650]); await touch('touchCancel');
    await wait(m, () => DC.input.stick.x === 0 && !document.getElementById('stick').classList.contains('on'));
    assert.equal(await ev(m, () => visualViewport.scale), 1);
    const y0 = await ev(m, () => DC.game.cam.yaw);
    await touch('touchStart', [320, 450]); for (let x = 310; x > 220; x -= 15) await touch('touchMove', [x, 450]); await touch('touchEnd');
    await wait(m, y => Math.abs(DC.game.cam.yaw - y) > 0.2, y0);

    await m.tap('#pause svg'); await screen(m, 'paused');
    await m.tap('#settings2'); await m.tap('#o-invert'); assert.equal(await ev(m, () => DC.prefs.invert), true);
    await m.tap('#dlg-settings [data-close]'); await m.tap('#resume'); await screen(m, 'play');
    await m.setViewportSize({ width: 844, height: 390 }); await wait(m, () => DC.hud.W === 844);
    for (const id of ['#t-use', '#t-tune', '#pause', '#bookbtn']) { const [x, y] = await mid(id); assert.ok(await ev(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`); }
    await m.setViewportSize({ width: 390, height: 844 }); await wait(m, () => DC.hud.W === 390);

    await go(m, 'waking', 1, 'find'); await toItem(m); await m.waitForSelector('#prompt:not([hidden])'); await tap('#t-use'); await wait(m, () => DC.game.task.count === 1);
    await wait(m, () => DC.game.line?.t > 0.4); await m.tap('#next'); await wait(m, () => !DC.game.task.sub);
    let bi = await go(m, 'automat', 1, 'tune'); await touch('touchStart', await mid('#t-tune')); await past(m, bi); await touch('touchEnd');
    bi = await go(m, 'rooftops', 2, 'shape'); await wait(m, () => DC.game.tuner.target);
    const [tx, ty] = await mid('#t-tune'); await touch('touchStart', [tx, ty]); await wait(m, () => DC.game.tuner.held);
    await touch('touchMove', [tx, ty - 30]); await touch('touchMove', [tx, ty - 60]); await past(m, bi); await touch('touchEnd');
    await go(m, 'council', 1, 'travel'); await m.waitForSelector('#stickzone');
    await touch('touchStart', [90, 700]); await touch('touchMove', [90, 640]); await wait(m, () => DC.game.task.v > 2); await touch('touchEnd');
    await m.tap('#pause'); await m.tap('#quit'); await screen(m, 'title');
    await m.tap('#chapters'); await m.tap('#chaplist [data-ch="1"]'); await playing(m, 'lobby', 0);
    await go(m, 'lobby', 0, 'choose'); await wait(m, () => DC.game.task.t > 0.3); await m.tap('#opts-list button >> nth=0'); await wait(m, () => !DC.game.choice);
    await m.context().close();
    console.log('touch: scrolling, multi-touch, cancel, look, landscape, interaction, tuning, shaping, driving, choices OK');
  }

  if (want('layout')) {
    const faults = [];
    for (const [w, h, t] of [[1280, 720, 0], [390, 844, 1], [844, 390, 1], [768, 1024, 1], [1024, 768, 1], [360, 640, 1]]) {
      if (process.env.SIZES && !process.env.SIZES.includes(`${w}x${h}`)) continue;
      const p = await open({ viewport: { width: w, height: h }, hasTouch: !!t, isMobile: !!t }, { offline: true });
      const check = async name => {
        await ev(p, () => { const g = DC.game; if (!g.line && !g.choice) { g.startLine({ id: 'x', who: 'bumstead', mood: 'calm', fx: '', text: 'I have a jigsaw in front of me, and however I move the pieces around the table, nothing in this city ever seems to fit together.' }, true); g.line.dur = 1e6; } else if (g.line) g.line.dur = 1e6; });
        await p.waitForTimeout(500);
        for (const f of await layout(p)) faults.push(`${w}x${h} ${name}: ${f}`);
        if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${w}x${h}-${name}.png` });
      };
      await go(p, 'waking', 1, 'find'); await toItem(p); await ev(p, () => { DC.hud.banner('Chapter 1', 'Room 614', 'Room 614', 1e6); DC.hud.clue('A pinprick', 'A tiny wound between the eyes, still fresh.'); }); await check('find');
      await go(p, 'precinct', 0, 'solve'); await check('solve');
      await go(p, 'goodwins', 1, 'balance'); await check('balance');
      await go(p, 'limbo', 0, 'rhythm'); await check('rhythm');
      await go(p, 'limbo', 1, 'maze'); await check('maze');
      await go(p, 'billboard', 1, 'fight'); await check('fight');
      await go(p, 'homecoming', 0, 5); await check('talk');
      await go(p, 'council', 1, 'travel'); await check('drive');
      await p.context().close();
    }
    assert.ok(!faults.length, faults.join('\n'));
    console.log('layout: words stay at the edges on desktop, phone and tablet OK');
  }

  if (want('safari')) {
    for (const name of ['iPhone 13', 'iPad (gen 7) landscape']) {
      const s = await open({ ...devices[name], deviceScaleFactor: 1 }, { query: '?q=low' });
      await s.tap('#m-solo'); await s.tap('#play'); await playing(s, 'waking', 0);
      await s.tap('#skip'); await playing(s, 'waking', 1); await wait(s, () => DC.voices.ctx?.state === 'running' && DC.voices.cur);
      await go(s, 'inspector', 0, 'go'); await s.waitForSelector('#touch:not([hidden])');
      const p0 = await pos(s);
      await ev(s, () => {
        const z = document.getElementById('stickzone'), fire = (type, x, y) => z.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, isPrimary: true }));
        const y = innerHeight - 150; fire('pointerdown', 80, y); fire('pointermove', 80, y - 50); window.lift = () => fire('pointerup', 80, y - 50);
      });
      await moved(s, p0); await ev(s, () => window.lift());
      await go(s, 'lobby', 0, 'choose'); await wait(s, () => DC.game.task.t > 0.3); await s.tap('#opts-list button >> nth=0'); await wait(s, () => !DC.game.choice);
      await s.reload(); await screen(s, 'title'); await wait(s, () => document.getElementById('playlabel').textContent === 'Continue');
      await s.tap('#play'); await playing(s, 'lobby', 0);
      await s.context().close();
    }
    console.log('safari: iPhone and iPad audio, voices, touch, choices and resuming OK');
  }

  if (want('live')) {
    const p1 = await open(small), p2 = await open(small);
    await go(p1, 'waking', 1, 'find'); await wait(p1, () => DC.link.status === 'live');
    await go(p2, 'waking', 1, 'find');
    for (const p of [p1, p2]) { await wait(p, () => DC.link.peers.size >= 1 && +document.body.dataset.ghosts >= 1); await p.waitForSelector('#party:not([hidden])'); }
    const z = await ev(p2, () => (DC.game.me.p[2] += 0.8));
    await wait(p1, z => [...DC.link.peers.values()].some(q => Math.abs(q.z - z) < 0.2), z);
    await ev(p2, () => { const t = DC.game.task; t.take(t.items[0]); });
    await wait(p1, () => DC.game.task.count === 1);
    await ev(p1, () => { DC.game.tuner.will = 10; DC.game.tuner.idle = -100; });
    await p2.click('#aid'); await wait(p1, () => DC.game.tuner.will === 100);
    await wait(p1, () => DC.link.world.will > 0);
    await go(p2, 'inspector', 0, 'go'); await wait(p1, () => +document.body.dataset.ghosts === 0 && [...DC.link.peers.values()].some(q => q.s.s >> 4 === 3));
    await p1.click('#pause'); await p1.click('#follow button'); await playing(p1, 'inspector', 0);
    await wait(p2, () => DC.link.peers.size === 1);
    await p2.keyboard.press('Escape'); await screen(p2, 'paused'); await wait(p1, () => DC.link.peers.size === 0);
    await p2.click('#resume'); await wait(p1, () => DC.link.peers.size === 1);

    for (const p of [p1, p2]) { await ev(p, () => DC.launchShift()); await playing(p, 'shift'); await wait(p, () => DC.game.task.link); }
    await wait(p1, () => DC.link.peers.size >= 1 && +document.body.dataset.ghosts >= 1);
    const i = await (await wait(p1, () => { const i = DC.game.task.w.st.indexOf(1); return i >= 0 ? i + 1 : 0; })).jsonValue() - 1;
    for (const p of [p1, p2]) {
      await ev(p, i => { const g = DC.game, h = g.task.hs[i]; g.me.place([h.b.x * 0.55, 0, h.b.z * 0.55]); g.world.collide(g.me.p); g.cam.yaw = Math.atan2(h.b.x - g.me.p[0], h.b.z - g.me.p[2]); g.task.spawnT = 1e9; }, i);
      await wait(p, i => DC.game.tuner.target?.i === i, i); await p.keyboard.down('KeyF');
    }
    await wait(p1, () => DC.game.task.w.saved >= 1);
    for (const p of [p1, p2]) { await p.keyboard.up('KeyF'); await p.context().close(); }
    console.log('live: presence, movement, shared finds, lent will, follow, pause and rejoin, Midnight Shift OK');
  }

  if (want('text')) {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    console.log('text entry OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => { const A = window.__TRAILER__; await A.scene('midnight', 1, { to: 'oppose', hud: true, mute: true }); A.skip(1); for (let i = 0; i < 20; i++) A.step(1 / 20); return { s: A.state(), cues: A.cues().filter(c => c.type === 'sfx').map(c => c.id) }; });
    const one = await shoot(), two = await shoot();
    assert.ok(one.s.t > 0.9); assert.deepEqual(one, two); assert.deepEqual(net, []);
    await f.context().close();
    console.log('capture: deterministic and offline OK');
  }
  assert.deepEqual(errors, []);
} catch (e) { if (errors.length) console.error(errors.join('\n')); throw e; } finally { await browser.close(); }
