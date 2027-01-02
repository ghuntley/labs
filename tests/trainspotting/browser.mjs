// Real keyboard, mouse and multi-touch input, voices, two live profiles, saves, resuming,
// layout, offline play and deterministic capture.
// Needs serve-realtime, CHROME and playwright-core on NODE_PATH.
// WEBKIT=1 (or a path to WebKit) runs the iPhone and iPad checks in Safari's engine instead.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium, webkit, devices } = createRequire(import.meta.url)('playwright-core');
const url = process.env.TS_URL ?? 'http://localhost:8766/games/trainspotting/';
const WK = process.env.WEBKIT, only = process.env.ONLY ?? (WK ? 'safari' : null), smoke = !!process.env.TS_SMOKE, shots = process.env.TS_SHOTS;
const browser = WK ? await webkit.launch(WK === '1' ? {} : { executablePath: WK })
  : await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-angle=swiftshader'] });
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
  if (!query.includes('trailer')) { await screen(p, 'title'); await wait(p, () => window.TS); }
  return p;
}
const playing = (p, i = -1) => wait(p, i => TS.screen === 'play' && TS.game?.mode === 'play' && (i < 0 || +document.body.dataset.ch === i), i);

// A stand-in chapter that walks through every kind of interaction, so these checks do not hang on the script.
const fixture = (p, i = 0, steps = ['talk', 'choose', 'roam', 'game']) => ev(p, async ([i, steps]) => {
  const { chapter, scene } = await import('/games/trainspotting/js/core/script.js');
  const lines = { a: 'spud!manic: Right then, here we go again, down the road and round the corner before anybody notices.\nrenton!wry: After you.', b: 'vo!calm: This is how it starts, every single time, with somebody saying it will only take a minute.' };
  window.F = { log: [] };
  const run = function* (g) {
    const log = g.rehearsal ? [] : F.log;
    for (const s of steps) {
      const [k, arg] = s.split(':');
      if (k === 'talk') yield g.say('a');
      if (k === 'choose') log.push(yield g.choose('Which way now?', ['Left along the canal and hope for the best', 'Right through the market', { say: 'a.1' }]));
      if (k === 'roam') { const at = g.w.free(g.near(g.me, 6)); yield g.tasks('Find the thing', [{ at, label: 'Pick it up', take: true, prop: 'g_wallet' }]); }
      if (k === 'free') { if (arg) g.over('b'); yield g.free('Have a wander', () => false); }
      if (k === 'game') log.push(yield g.play(arg || 'hold', { goal: 'Give it a go', n: 3 }));
    }
  };
  const mk = id => scene({ id, title: 'Fixture', place: 'Leith', set: 'park', me: ['renton', 'lawn'], cast: { spud: ['spud', 'lawn@0,2,3.14'] }, run });
  const ch = chapter({ id: TS.CHAPTERS[i].id, lines, scenes: [mk('one'), mk('two')] });
  TS.CHAPTERS[i].load = async () => ({ default: ch });
}, [i, steps]);
const go = async (p, i, steps) => { await fixture(p, i, steps); await ev(p, i => TS.launch(i), i); await playing(p, i); };
const pos = p => ev(p, () => [TS.game.me.x, TS.game.me.z]);
const moved = (p, [x, z], d = 0.6) => wait(p, ([x, z, d]) => Math.hypot(TS.game.me.x - x, TS.game.me.z - z) > d, [x, z, d]);
const toItem = p => ev(p, () => { const g = TS.game; g.me.place({ ...g.w.free(g.items[0].p) }); });
const finish = p => ev(p, () => { const g = TS.game; g.si = g.ch.scenes.length - 1; g.cleared = g.ch.scenes.length; g.skipScene(); });
const talking = p => wait(p, () => TS.game.talk?.t > 0.35);
const asking = p => wait(p, () => TS.game.choice?.t > 0.4);

const layout = p => ev(p, () => {
  const W = innerWidth, H = innerHeight, bad = [], core = [W * 0.36, H * 0.4, W * 0.64, H * 0.6];
  const seen = e => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
  const walk = document.createTreeWalker(document.getElementById('hud'), NodeFilter.SHOW_TEXT), range = document.createRange();
  for (let n; (n = walk.nextNode());) {
    if (!n.data.trim() || !seen(n.parentElement)) continue;
    range.selectNodeContents(n);
    for (const r of range.getClientRects()) {
      if (!n.parentElement.closest('#result') && r.right > core[0] && r.left < core[2] && r.bottom > core[1] && r.top < core[3]) { bad.push('middle: ' + n.data.slice(0, 40)); break; }
      if (r.left < -1 || r.right > W + 1 || r.top < -1 || r.bottom > H + 1) { bad.push('offscreen: ' + n.data.slice(0, 40)); break; }
    }
  }
  for (const b of document.querySelectorAll('#hud button, #pads button')) {
    if (!seen(b)) continue; const r = b.getBoundingClientRect();
    if (!b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))) bad.push('covered: ' + (b.id || b.textContent.slice(0, 30)));
  }
  const box = id => [...document.getElementById(id).children].filter(seen).map(k => k.getBoundingClientRect()).filter(r => r.height && r.width);
  const G = ['tl', 'tr', 'bottom', 'pads'].map(id => [id, box(id)]);
  for (let i = 0; i < G.length; i++) for (let j = i + 1; j < G.length; j++) if (G[i][1].some(a => G[j][1].some(b => a.left < b.right - 2 && b.left < a.right - 2 && a.top < b.bottom - 2 && b.top < a.bottom - 2))) bad.push(`overlap: ${G[i][0]} ${G[j][0]}`);
  return bad;
});

try {
  if (want('voice')) {
    const v = await open(small);
    const voiced = await ev(v, async () => (await import('/games/trainspotting/js/audio/voiced.js')).VOICED);
    if (voiced.length) {
      await v.click('#play'); await playing(v);
      await ev(v, id => { if (TS.game.ch.id !== id) TS.launch(TS.CHAPTERS.findIndex(c => c.id === id)); }, voiced[0]);
      await wait(v, () => TS.sound.c?.state === 'running' && TS.voices.cur && TS.sound.duck);
      assert.ok(await ev(v, () => { const s = TS.game.talk || TS.game.voice; return !s || Math.abs(s.dur - TS.voices.cur.c.b.duration) < 0.3; }));
      await wait(v, () => !document.getElementById('sub').hidden);
      console.log('voice: recorded lines play with subtitles OK');
    } else console.log('voice: no recordings yet, skipped');
    await v.context().close();
  }

  if (want('desk')) {
    const a = await open();
    if (!smoke) { await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close'); }
    await a.click('#settings'); await a.fill('[data-k=shake]', '0'); await a.click('[data-k=auto]');
    await a.keyboard.press('Escape'); await screen(a, 'title');
    await a.click('#crew'); assert.equal(await a.textContent('#crew'), 'Crew: off');
    await fixture(a, 0, ['talk', 'choose', 'roam', 'game:hold', 'game:timing']);
    await a.click('#play'); await playing(a, 0);
    assert.equal(await ev(a, () => TS.stage.opts.shake), 0); assert.equal(await ev(a, () => TS.link.want), false);
    await wait(a, () => TS.sound.c?.state === 'running');
    await talking(a); await a.keyboard.press('Space'); await wait(a, () => TS.game.talk?.i === 1);
    await talking(a); await a.mouse.click(640, 300);
    await asking(a); await a.keyboard.press('Digit2'); await wait(a, () => F.log[0] === 1);
    await wait(a, () => TS.game.roam);
    const p0 = await pos(a); await a.keyboard.down('KeyW'); await moved(a, p0);
    // a word in passing does not take the key away
    await ev(a, () => { TS.game.say('a.1'); }); await talking(a); await ev(a, () => TS.game.skipTalk()); await moved(a, await pos(a), 0.3); await a.keyboard.up('KeyW');
    const y0 = await ev(a, () => TS.stage.yaw); await a.mouse.move(600, 300); await a.mouse.down(); await a.mouse.move(700, 300, { steps: 5 }); await a.mouse.up();
    await wait(a, y => Math.abs(TS.stage.yaw - y) > 0.2, y0);
    await toItem(a); await a.waitForSelector('#prompt:not([hidden])'); await a.keyboard.press('KeyE');
    await wait(a, () => TS.game.game?.name === 'hold');
    await a.keyboard.down('Space'); await wait(a, () => TS.game.game?.name === 'timing'); await a.keyboard.up('Space');
    await ev(a, () => TS.game.game.lose('Nope')); await a.waitForSelector('#result[data-kind=fail]:not([hidden])');
    await a.click('#rgo'); await wait(a, () => TS.game.mode === 'play' && TS.game.fails === 1);
    await a.keyboard.press('Escape'); await screen(a, 'paused');
    const t0 = await ev(a, () => TS.game.time); await a.waitForTimeout(300); assert.equal(await ev(a, () => TS.game.time), t0);
    await a.click('#prec'); await a.waitForSelector('#infobody p'); await a.click('#info .back'); await a.click('#resume'); await screen(a, 'play');
    await fixture(a, 1, ['free']);
    await finish(a); await a.waitForSelector('#result[data-kind=end]:not([hidden])');
    await a.click('#rgo'); await playing(a, 1);
    await a.click('#pausebtn'); await a.click('#pselect'); await screen(a, 'chapters');
    assert.equal(await a.locator('#chaplist [data-ch]').count(), 20); assert.equal(await a.locator('#chaplist .done').count(), 1);
    await fixture(a, 19, ['game:aim']); await a.click('#chaplist [data-ch] >> nth=19'); await playing(a, 19);
    await wait(a, () => TS.game.game?.cool <= 0); await a.mouse.click(640, 360); await wait(a, () => TS.game.game.miss + TS.game.game.hits === 1);
    await finish(a); await a.click('#rgo'); await screen(a, 'ending'); await a.click('#endgo'); await screen(a, 'title');
    if (!smoke) { await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close'); }
    await a.reload(); await screen(a, 'title'); await wait(a, () => document.body.dataset.done === '2');
    assert.equal(await a.textContent('#playlabel'), 'Continue');
    await a.context().close();
    console.log('desktop: settings, dialogue, choice, movement, look, interaction, retry, pause, chapters, aim, ending, saves OK');
  }

  if (want('resume')) {
    for (const offline of [false, true]) {
      const r = await open(small, { offline });
      assert.equal(await r.textContent('#playlabel'), 'Play');
      await go(r, 4, ['free']); await ev(r, () => { TS.game.flags.kept = 7; }); await r.click('#pausebtn'); await r.click('#skipscene');
      await wait(r, () => TS.game.si === 1 && TS.game.mode === 'play' && TS.save.sc === 1);
      await r.click('#pausebtn'); await r.click('#quit'); await screen(r, 'title');
      await r.reload(); await screen(r, 'title'); await wait(r, () => document.getElementById('playlabel').textContent === 'Continue');
      await fixture(r, 4, ['free']); await r.click('#play'); await playing(r, 4);
      assert.equal(await ev(r, () => TS.game.si), 1); assert.equal(await ev(r, () => TS.game.flags.kept), 7);
      if (offline) { await ev(r, () => TS.launchLive()); await playing(r); await wait(r, () => TS.game.game?.t > 1 && !TS.game.game.online); }
      await r.context().close();
    }
    console.log('resume: autosave survives reload online and offline; offline match plays OK');
  }

  if (want('touch')) {
    const m = await open(phone, { offline: true });
    const cdp = await m.context().newCDPSession(m);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const mid = async (sel, id = 1, min = 44) => { const b = await m.locator(sel).boundingBox(); assert.ok(b.width >= min && b.height >= min, `${sel} ${b.width}x${b.height}`); return [b.x + b.width / 2, b.y + b.height / 2, id]; };
    const tap = async (sel, min) => { await touch('touchStart', await mid(sel, 1, min)); await touch('touchEnd'); };
    await m.tap('#select'); await screen(m, 'chapters');
    await touch('touchStart', [195, 700]); for (let y = 690; y > 250; y -= 20) await touch('touchMove', [195, y]); await m.waitForTimeout(200); await touch('touchEnd');
    await wait(m, () => document.getElementById('chaplist').scrollTop > 50);
    await m.tap('#chapters .back'); await screen(m, 'title');
    await fixture(m, 0, ['talk', 'choose', 'roam', 'game:carry', 'game:dance', 'game:bingo', 'game:climb']);
    await m.tap('#play'); await playing(m, 0); await ev(m, () => { TS.game.auto = false; });
    await talking(m); assert.ok(await m.isHidden('#touch')); await m.touchscreen.tap(200, 400); await wait(m, () => TS.game.talk?.i === 1);
    await m.tap('#skipbtn'); await asking(m); await m.tap('#opts button >> nth=0'); await wait(m, () => TS.game.roam);
    await m.waitForSelector('#touch:not([hidden])');
    const p0 = await pos(m);
    await touch('touchStart', [90, 700]); await touch('touchMove', [90, 680]); await touch('touchMove', [90, 650]); await moved(m, p0);
    await touch('touchCancel'); await wait(m, () => TS.input.touch.y === 0 && !document.getElementById('stick').classList.contains('on'));
    const y0 = await ev(m, () => TS.stage.yaw);
    await touch('touchStart', [300, 450]); for (let x = 290; x > 200; x -= 15) await touch('touchMove', [x, 450]); await touch('touchEnd');
    await wait(m, y => Math.abs(TS.stage.yaw - y) > 0.2, y0);
    await toItem(m); await m.waitForSelector('#prompt:not([hidden])'); await tap('[data-act=act]');
    await wait(m, () => TS.game.game?.name === 'carry'); await m.waitForSelector('[data-act=alt]:not([hidden])');
    // steer and press together
    const alt = await mid('[data-act=alt]'), p1 = await pos(m);
    await touch('touchStart', [90, 700]); await touch('touchMove', [90, 650]); await touch('touchStart', [90, 650], alt);
    await moved(m, p1, 0.4); await wait(m, () => TS.input.touch.held.has('alt'));
    await touch('touchEnd'); await wait(m, () => !TS.input.touch.held.size && TS.input.touch.y === 0);
    await ev(m, () => TS.game.game.win(1));
    await wait(m, () => TS.game.game?.name === 'dance'); await m.waitForSelector('#taps:not([hidden])');
    await ev(m, () => { const G = TS.game.game; Object.defineProperty(G.list[0], 't', { get: () => G.t }); G.list[0].lane = 2; G.list[0].hit = 0; });
    await tap('#taps button >> nth=2'); await wait(m, () => TS.game.game.hits >= 1);
    await ev(m, () => TS.game.game.win(1));
    await wait(m, () => TS.game.game?.name === 'bingo' && TS.game.game.cur);
    const cell = await ev(m, () => { const G = TS.game.game; G.called.add(G.cells[3].n); return 3; });
    await tap('.cells button >> nth=3', 40); await wait(m, c => TS.game.game.cells[c].on, cell);
    await ev(m, () => TS.game.game.win(1));
    await wait(m, () => TS.game.game?.name === 'climb'); await tap('#taps [aria-label=up]'); await wait(m, () => TS.game.game.n === 1);
    assert.equal(await ev(m, () => visualViewport.scale), 1);
    await m.tap('#pausebtn'); await m.tap('#psettings'); await m.tap('[data-k=invert]'); assert.equal(await ev(m, () => TS.prefs.invert), true);
    await m.tap('#opts-screen .back'); await m.tap('#resume'); await screen(m, 'play');
    await m.context().close();
    console.log('touch: scrolling, taps, stick, look, simultaneous controls, cancel, rhythm, grid and sequence pads OK');
  }

  if (want('layout')) {
    const faults = [];
    for (const [w, h, t] of [[1280, 720, 0], [390, 844, 1], [844, 390, 1], [768, 1024, 1], [1024, 768, 1], [667, 375, 1]].filter(v => !process.env.SIZE || process.env.SIZE === v[0] + 'x' + v[1])) {
      const p = await open({ viewport: { width: w, height: h }, hasTouch: !!t, isMobile: !!t }, { offline: true });
      const check = async k => { await p.waitForTimeout(450); for (const f of await layout(p)) faults.push(`${w}x${h} ${k}: ${f}`); if (shots) await p.screenshot({ path: `${shots}/${w}x${h}-${k}.png` }); };
      const hold = () => ev(p, () => { const g = TS.game; g.auto = false; if (!g.talk && !g.voice) g.over('a.0'); if (g.talk) g.talk.dur = 1e6; });
      const speak = () => ev(p, () => { const g = TS.game; g.over('a.0', { now: true }); g.update(0.001, {}); g.voice.dur = 1e6; });
      await go(p, 0, ['talk', 'choose', 'roam', 'game:chase', 'game:carry', 'game:dance', 'game:bingo', 'game:climb', 'game:football', 'game:juggle']);
      await talking(p); await hold(); await check('talk'); await ev(p, () => TS.game.skipTalk());
      await asking(p); await check('choose'); await ev(p, () => TS.game.choose_(0));
      await wait(p, () => TS.game.roam); await toItem(p); await speak(); await check('roam'); await ev(p, () => TS.game.useItem(TS.game.items[0]));
      for (const k of ['chase', 'carry', 'dance', 'bingo', 'climb', 'football', 'juggle']) {
        await wait(p, k => TS.game.game?.name === k && TS.game.game.t > 0.3, k); await speak();
        await ev(p, () => { const G = TS.game.game; G.lose = () => {}; }); await check(k); await ev(p, () => TS.game.game.win(1));
      }
      await wait(p, () => TS.game.si === 1 && TS.game.mode === 'play'); await finish(p); await p.waitForSelector('#result:not([hidden])'); await check('result');
      await p.context().close();
    }
    assert.ok(!faults.length, faults.join('\n'));
    console.log('layout: words stay at the edges on desktop, phone and tablet OK');
  }

  if (want('live')) {
    const p1 = await open(small), p2 = await open(small);
    await go(p1, 1, ['free']); await wait(p1, () => TS.link.status === 'live');
    await go(p2, 1, ['free']);
    for (const p of [p1, p2]) await wait(p, () => TS.link.peers.size >= 1 && TS.stage.peers.size >= 1);
    const x = await ev(p2, () => (TS.game.me.b.x += 1.5));
    await wait(p1, x => [...TS.link.peers.values()].some(q => Math.abs(q.x - x) < 0.3), x);
    await p2.click('#aidbtn'); await wait(p1, () => TS.game.boost > 0 && TS.link.world.kitty > 0);
    await go(p2, 5, ['free']); await wait(p1, () => [...TS.link.peers.values()][0]?.ch === 5);
    await p1.waitForTimeout(300); await p1.click('#pausebtn'); await p1.click('#joinlist button'); await playing(p1, 5);
    await wait(p2, () => [...TS.link.peers.values()][0]?.ch === 5);
    await p2.keyboard.press('Escape'); await screen(p2, 'paused'); await wait(p1, () => TS.link.peers.size === 0);
    await p2.click('#resume'); await wait(p1, () => TS.link.peers.size === 1);
    for (const p of [p1, p2]) { await ev(p, () => TS.launchLive()); await playing(p); await wait(p, () => TS.game.game?.online); }
    await wait(p1, () => TS.link.peers.size === 1);
    const [s1, t1] = await ev(p1, () => [TS.game.game.slot, TS.game.game.team]), t2 = await ev(p2, () => TS.game.game.team);
    assert.notEqual(t1, t2);
    const n0 = await ev(p2, s => TS.game.game.m.players[s].actN, s1);
    await p1.keyboard.press('Space'); await wait(p2, ([s, n]) => TS.game.game.m.players[s].actN !== n, [s1, n0]);
    await p2.context().close(); await wait(p1, () => TS.game.game.m.players.filter(q => q.human).length === 1);
    await p1.context().close();
    console.log('live: crew presence, movement, help, joining, pause and rejoin, shared match OK');
  }

  if (want('text')) {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    const q = await open({ viewport: { width: 640, height: 360 } }, { query: '?debug&q=low', offline: true });
    await go(q, 0, ['game:brawl']); await q.click('#pausebtn'); await q.click('#psettings');
    await q.selectOption('#optlist select', 'medium'); await wait(q, () => TS.view.qname === 'medium' && TS.stage.d === TS.game);
    await q.click('#opts-screen .back'); await q.click('#resume'); await q.waitForTimeout(800);
    await q.context().close();
    console.log('text entry and live quality switching OK');
  }

  if (want('safari')) {
    for (const name of ['iPhone 13', 'iPad (gen 7) landscape']) {
      const s = await open({ ...devices[name], deviceScaleFactor: 1 }, { query: '?debug&q=low', offline: true });
      await fixture(s, 0, ['talk', 'choose', 'free']); await s.tap('#play'); await playing(s, 0);
      await wait(s, () => TS.sound.c?.state === 'running'); await talking(s); await s.tap('#skipbtn'); await asking(s); await s.tap('#opts button >> nth=0');
      await s.waitForSelector('#touch:not([hidden])'); const p0 = await pos(s);
      await ev(s, () => { const z = document.getElementById('stickzone'), fire = (type, x, y) => z.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, isPrimary: true })); const y = innerHeight - 150; fire('pointerdown', 80, y); fire('pointermove', 80, y - 50); window.lift = () => fire('pointerup', 80, y - 50); });
      await moved(s, p0); await ev(s, () => window.lift());
      await s.tap('#pausebtn'); await s.tap('#quit'); await s.reload(); await screen(s, 'title'); await wait(s, () => document.getElementById('playlabel').textContent === 'Continue');
      await s.context().close();
    }
    console.log('safari: iPhone and iPad audio, touch, choices and resuming OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min&size=480x270' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.trailer?.ready);
    const shoot = () => ev(f, async () => { const g = await trailer.load('chase', 0, 2); for (let i = 0; i < 5; i++) trailer.frame(1 / 30); return [g.time.toFixed(3), g.me.x.toFixed(3), g.me.z.toFixed(3), trailer.cues.length]; });
    const one = await shoot(); assert.ok(+one[0] > 2); assert.deepEqual(one, await shoot()); assert.deepEqual(net, []);
    await f.context().close(); console.log('capture: deterministic and offline OK');
  }
  if (want('render')) {
    for (const q of ['low', 'medium', 'high']) {
      const f = await open({ viewport: { width: 320, height: 180 } }, { query: `?trailer=1&q=${q}&size=320x180` });
      f.on('console', m => { if (/Texture marked for update|Shader Error|VALIDATE_STATUS/.test(m.text())) errors.push(`${q}: ${m.text().slice(0, 300)}`); });
      await wait(f, () => window.trailer?.ready);
      // coming back to the first scene brings back textures given up in between
      for (const [c, s] of [['chase', 'street'], ['interview', 'cafe'], ['fives', 'first'], ...(q === 'high' ? [] : [['chase', 'street']])]) {
        const r = await ev(f, async ([c, s]) => {
          const V = trailer.api.view, gl = V.r.getContext();
          const g = await trailer.load(c, s, { skip: 2 }); trailer.frame(1 / 60); trailer.frame(1 / 60); trailer.frame(1 / 60);
          let moving = -1, key = 0;
          if (V.post?.T) { const t = V.post.T.vel, b = new Uint16Array(t.width * t.height * 4); V.r.readRenderTargetPixels(t, 0, 0, t.width, t.height, b); moving = 0; for (let k = 2; k < b.length; k += 4) if (b[k]) moving++; }
          if (c === 'interview') { g.frame(g.me, 'ots'); trailer.frame(1 / 60); key = V.lighting.key.intensity; g.frame(g.me, 'close', { handheld: 0.5 }); trailer.frame(1 / 60); trailer.frame(1 / 60); }
          const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
          let sum = 0, sq = 0; for (let k = 0; k < px.length; k += 4) { const l = (px[k] + px[k + 1] + px[k + 2]) / 3; sum += l; sq += l * l; }
          const n = W * H, mean = sum / n; let samplers = 0, lit = 0, flat = 0;
          for (const p of V.r.info.programs) {
            let k2 = 0;
            for (let k = gl.getProgramParameter(p.program, gl.ACTIVE_UNIFORMS) - 1; k >= 0; k--) { const u = gl.getActiveUniform(p.program, k); if ([gl.SAMPLER_2D, gl.SAMPLER_CUBE, gl.SAMPLER_3D, gl.SAMPLER_2D_ARRAY, gl.SAMPLER_2D_SHADOW].includes(u.type)) k2 += u.size; }
            samplers = Math.max(samplers, k2);
          }
          V.world.traverse(o => { if (o.userData.m && o.material.isMeshStandardMaterial && o.material.normalMap) lit++; if (o.material?.isMeshLambertMaterial) flat++; });
          return { mean, spread: Math.sqrt(sq / n - mean * mean), samplers, lit, flat, env: !!V.scene.environment, post: !!V.post, moving, key, meter: !!V.post?.u.tExpo.value };
        }, [c, s]);
        const at = `${q} ${c}/${s}: ${JSON.stringify(r)}`;
        assert.ok(r.mean > 4 && r.mean < 235 && r.spread > 4, at);
        assert.ok(r.samplers <= 16 && r.lit > 3 && !r.flat && r.env && r.post && r.meter, at);
        if (q !== 'low' && c === 'chase') assert.ok(r.moving > 0, at);
        if (c === 'interview') assert.ok(r.key > 0, at);
      }
      await f.context().close();
    }
    console.log('render: physically based picture at low, medium and high within WebGL 2 limits OK');
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
