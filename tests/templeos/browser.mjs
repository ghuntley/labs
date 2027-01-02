// Real keyboard, mouse and multi-touch input, two live profiles, leaderboard,
// saved progress, offline play and deterministic capture.
// Needs an empty serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium, webkit, devices } = createRequire(import.meta.url)('playwright-core');
const url = process.env.TEMPLEOS_URL ?? 'http://localhost:8766/games/templeos/';
const only = process.env.ONLY;
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const errors = [];
const desk = { viewport: { width: 1280, height: 720 } };
const small = { viewport: { width: 800, height: 450 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };

const wait = (p, fn, arg, timeout) => p.waitForFunction(fn, arg, { timeout });
const ev = (p, fn, arg) => p.evaluate(fn, arg);
const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}][data-loading="0"]`, { state: 'attached' });
const text = (p, sel, re) => wait(p, ([s, r]) => new RegExp(r).test(document.querySelector(s)?.textContent || ''), [sel, re]);
async function open(opts = desk, { offline = false, query = '?debug&q=min' } = {}) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  p.setDefaultTimeout(45000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query);
  if (!query.includes('trailer')) { await screen(p, 'title'); await wait(p, () => window.TOS); }
  return p;
}
const enter = async (p, id = '#play', how = 'click') => { await p[how](id); await screen(p, 'hub'); await wait(p, () => TOS.input.on); };
const go = async (p, id, o = {}) => { await ev(p, ([i, o]) => { TOS.open(i, undefined, o); }, [id, o]); await ready(p, id); };
const ready = async (p, id) => { await wait(p, i => (document.body.dataset.prog === i || document.body.dataset.app === i) && document.body.dataset.loading === '0' && (TOS.app || (TOS.sim && TOS.sim.t > .1)), id); };
const home = async p => { await ev(p, () => { TOS.toHub(); }); await screen(p, 'hub'); };
const station = (p, id) => ev(p, i => { TOS.hub.place(i); }, id).then(() => wait(p, i => TOS.hub.near?.id === i && !document.getElementById('prompt').hidden, id));
const shell = async (p, c) => { await p.fill('#term-in', c); await p.press('#term-in', 'Enter'); };
const spot = (p, x, y, z) => ev(p, a => { const q = TOS.view.project(...a); return [q.x * innerWidth, q.y * innerHeight]; }, [x, y, z]);
const want = k => !only || only.split(',').includes(k);
// Text that strays into the middle of the play area, leaves the screen, or floats in the world.
const stray = p => ev(p, () => {
  const W = innerWidth, H = innerHeight, out = [];
  for (const id of ['banner', 'card', 'hint', 'prompt', 'subs', 'legend', 'tour', 'pops', 'simui']) {
    const e = document.getElementById(id); if (!e.getClientRects().length || (id === 'banner' && !e.classList.contains('on'))) continue;
    const r = e.getBoundingClientRect(); if (!r.width || !r.height) continue;
    if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) out.push(`${id} off screen`);
    const edge = Math.min(r.left, r.top, W - r.right, H - r.bottom);
    if (id === 'simui' ? edge > Math.min(W, H) * .2 : r.left < W * .58 && r.right > W * .42 && r.top < H * .58 && r.bottom > H * .42) out.push(`${id} in the middle`);
  }
  for (const l of document.querySelectorAll('#labels .lb:not([hidden])')) if (/[\p{L}\p{N}]/u.test(l.textContent)) out.push('label ' + l.textContent);
  return out;
});
const tidy = async (p, what) => { await p.waitForTimeout(400); assert.deepEqual(await stray(p), [], what); };

try {
  if (want('desk')) {
    const a = await open();
    await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close');
    await a.click('#settings'); await a.fill('#o-shake', '0'); await a.click('#m-close');
    await enter(a, '#solo');
    assert.equal(await a.textContent('#net'), 'Solo');
    assert.equal(await ev(a, () => TOS.view.opts.shake), 0);
    await wait(a, () => TOS.sound.B?.ctx.state === 'running' && TOS.sound.track);
    // walk, jump, look
    await a.keyboard.down('KeyW'); await wait(a, () => TOS.hub.me.z < 34); await a.keyboard.up('KeyW');
    await a.keyboard.down('ArrowRight'); await wait(a, () => TOS.hub.me.x > 1); await a.keyboard.up('ArrowRight');
    await a.keyboard.down('KeyE'); await wait(a, () => TOS.hub.me.y > .3); await a.keyboard.up('KeyE'); await wait(a, () => TOS.hub.j.ground);
    const yaw = await ev(a, () => TOS.hub.camYaw);
    await a.mouse.move(600, 400); await a.mouse.down(); await a.mouse.move(700, 400, { steps: 5 }); await a.mouse.up();
    await wait(a, y => Math.abs(TOS.hub.camYaw - y) > .2, yaw);
    await a.keyboard.press('KeyC'); await wait(a, () => document.body.classList.contains('classic')); await a.click('#b-classic'); await wait(a, () => !document.body.classList.contains('classic'));

    // the shell
    await station(a, 'shell'); await a.keyboard.press('Space'); await ready(a, 'shell');
    await shell(a, '6*7;'); await text(a, '#term-out', 'ans=0x2A=42');
    await a.click('[data-lesson="0"]'); await a.press('#term-in', 'Enter'); await text(a, '#term-out', 'Lesson complete');
    await a.fill('#term-in', 'GodBi'); await a.press('#term-in', 'Tab'); assert.equal(await a.inputValue('#term-in'), 'GodBiblePassage');
    await shell(a, 'GetI64("Age? ")+1;'); await text(a, '#term-out', 'Age\\?'); await shell(a, '40'); await text(a, '#term-out', '=41');
    await shell(a, 'while(1) Sleep(100);'); await a.click('#term-stop'); await text(a, '#term-out', 'Break!');
    await shell(a, 'CDC *dc=DCAlias; GrCircle(dc,100,100,50);'); await a.waitForSelector('.term-gfx canvas');
    await shell(a, 'Ed;'); await a.fill('#term-ed', 'I64 q=5;\n"q=%d\\n",q;'); await a.press('#term-ed', 'F5'); await text(a, '#term-out', 'q=5');
    await shell(a, 'Man("charter");'); await ready(a, 'library');
    // library
    await a.waitForSelector('#doc[data-doc=charter]');
    await a.click('#plain'); assert.match(await a.textContent('#doc pre'), /\$PURPLE\$/); await a.click('#plain');
    await a.click('[data-doc=welcome]'); await a.click('#doc .dd-link:text("Consult the oracle")'); await ready(a, 'oracle');
    // oracle
    await a.click('#okay'); await a.waitForSelector('#answer[data-kind=word]');
    await a.keyboard.press('Shift+F7'); await a.waitForSelector('#answer[data-kind=passage] blockquote');
    await a.click('[data-ask=doodle]'); await a.click('#okay'); await a.waitForSelector('#answer[data-kind=doodle] canvas');
    assert.equal(await a.getAttribute('body', 'data-seals'), '1');
    await a.keyboard.press('F6'); await a.click('text=Edit in Psalmody'); await ready(a, 'psalmody');
    // psalmody and jukebox
    await a.click('text=Clear'); await a.click('[data-ona="51"]'); for (const k of 'sdfghjkl') await a.keyboard.press(k);
    await a.click('#ps-play'); await wait(a, () => document.body.dataset.seals === '2' && TOS.save.song.length === 18);
    await a.click('#app-menu'); await a.fill('#l-find', 'juke'); await a.press('#l-find', 'Enter'); await ready(a, 'jukebox');
    await a.click('[data-hymn=alone]'); await a.waitForSelector('.lyrics span.on'); await a.click('[data-r="8"]'); await text(a, '.reward', 'God says');
    await a.keyboard.press('Escape'); await screen(a, 'hub');
    // demos and files
    await a.keyboard.press('Tab'); await a.click('.tile[data-id=demos]'); await ready(a, 'demos');
    await a.click('[data-demo=hello]'); await text(a, '.codebox .term-out', 'Welcome, Terry');
    await a.click('[data-demo=cartesian]'); await a.fill('.stage input', 'x/2'); await a.click('.stage button');
    await go(a, 'files'); await a.click('[data-dir=Demo]'); await a.click('[data-dir="Demo/Games"]'); await a.click('[data-file="Demo/Games/ElephantWalk.HC"]');
    await a.click('#fopen'); await ready(a, 'elephant');
    // a game, start to finish
    await a.keyboard.down('KeyW'); await wait(a, () => TOS.sim.me.z < 8); await a.keyboard.up('KeyW');
    await a.keyboard.press('Escape'); await screen(a, 'paused');
    const frozen = await ev(a, () => TOS.sim.t); await a.waitForTimeout(400); assert.equal(await ev(a, () => TOS.sim.t), frozen);
    await a.click('#resume'); await screen(a, 'play');
    await ev(a, () => { const g = TOS.sim; for (const f of g.fruit) { f.x = g.me.x; f.z = g.me.z; } });
    await screen(a, 'result'); assert.equal(await a.getAttribute('#result', 'data-won'), '1');
    const next = await a.getAttribute('#r-next', 'data-id'); await a.click('#r-next'); await ready(a, next);
    // losing twice offers assist
    await go(a, 'thedead');
    for (let i = 0; i < 2; i++) { await ev(a, () => TOS.sim.lose('Overrun.')); await screen(a, 'result'); if (!i) { await a.click('#r-again'); await ready(a, 'thedead'); } }
    await a.click('#r-assist'); await ready(a, 'thedead'); assert.equal(await ev(a, () => TOS.sim.assist), 1);
    // mouse play
    await go(a, 'tictactoe'); await a.mouse.click(...await spot(a, 0, .15, 0)); await wait(a, () => TOS.sim.b[4] === 1 && TOS.sim.b.includes(2));
    await go(a, 'vocab'); await a.click(`#simui [data-cmd="${await ev(a, () => TOS.sim.opts.indexOf(TOS.sim.q))}"]`); await wait(a, () => TOS.sim.right === 1);
    await go(a, 'egypt', { scene: 'camp' }); await a.keyboard.press('KeyE'); await a.click('#simui [data-cmd=court]'); await wait(a, () => TOS.sim.scene === 'court' && document.body.dataset.loading === '0');
    await a.click('#b-pause'); await a.click('#leave'); await screen(a, 'hub');
    await station(a, 'offering'); await a.click('#prompt'); await a.click('#offer'); await text(a, '#modal-body', 'fire is at [1-9]'); await a.click('#m-close');
    await a.click('#b-pause'); await a.click('#quit'); await screen(a, 'title');
    await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close');
    await a.reload(); await screen(a, 'title');
    assert.match(await a.textContent('#record'), /3\/50 seals/);
    await a.context().close();
    console.log('desktop: audio, settings, movement, seven apps, games, pause, results, assist, leaderboard, persistence OK');
  }

  if (want('touch')) {
    const m = await open(phone, { offline: true });
    const cdp = await m.context().newCDPSession(m);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const mid = async (sel, id = 1) => { const b = await m.locator(sel).boundingBox(); assert.ok(b.width >= 43.5 && b.height >= 43.5, `${sel} ${b.width}x${b.height}`); return [b.x + b.width / 2, b.y + b.height / 2, id]; };
    const swipe = async (x, y0, y1) => { await touch('touchStart', [x, y0]); for (let y = y0; y > y1; y -= 20) await touch('touchMove', [x, y]); await touch('touchEnd'); };
    await m.tap('#browse'); await swipe(195, 650, 250); await wait(m, () => document.getElementById('l-grid').scrollTop > 50); await m.tap('#l-close');
    await enter(m, '#play', 'tap');
    await text(m, '#net', 'Offline');
    // steer and jump together
    const jump = await mid('[data-act=b]');
    await touch('touchStart', [80, 600]); await touch('touchMove', [80, 570]); await touch('touchMove', [80, 540]);
    await wait(m, () => TOS.hub.me.z < 35);
    await touch('touchStart', [80, 540], jump); await wait(m, () => TOS.hub.me.y > .2 && TOS.input.stick.y > .5);
    await touch('touchMove', [140, 600], jump); await wait(m, () => TOS.input.stick.x > .5);
    await touch('touchEnd'); await wait(m, () => !TOS.input.stick.x && !TOS.input.held.b);
    const yaw = await ev(m, () => TOS.hub.camYaw);
    await touch('touchStart', [250, 400]); for (let x = 260; x < 340; x += 20) await touch('touchMove', [x, 400]); await touch('touchEnd');
    await wait(m, y => Math.abs(TOS.hub.camYaw - y) > .2, yaw);
    await touch('touchStart', [80, 600]); await touch('touchMove', [120, 560]); await touch('touchCancel');
    await wait(m, () => TOS.input.stick.id === null && !document.getElementById('stick').classList.contains('on'));
    assert.equal(await ev(m, () => visualViewport.scale), 1);
    // text entry and scrolling in apps
    await station(m, 'shell'); await m.tap('[data-act=a]'); await ready(m, 'shell');
    await m.tap('#term-in'); await m.keyboard.type('2+2;'); await m.tap('#term-run'); await text(m, '#term-out', 'ans=0x4=4');
    await m.tap('[data-lesson="0"]'); await text(m, '#term-out', 'Lesson complete');
    await m.tap('#app-close'); await screen(m, 'hub');
    await go(m, 'library'); await m.tap('.only-narrow'); await m.tap('[data-doc=charter]'); await m.waitForSelector('#doc[data-doc=charter]');
    await go(m, 'psalmody'); await m.tap('[data-ona="60"]'); await text(m, '#ps-code', 'Play');
    await go(m, 'files'); await m.tap('[data-dir=Doc]'); await m.tap('[data-file="Doc/FAQ.DD"]'); await m.tap('#fopen'); await m.waitForSelector('#doc[data-doc=faq]');
    // touch play
    await go(m, 'tictactoe'); await m.touchscreen.tap(...await spot(m, 0, .15, 0)); await wait(m, () => TOS.sim.b[4] === 1);
    await go(m, 'varoom');
    const gas = await mid('[data-act=a]');
    await touch('touchStart', gas); await touch('touchStart', gas, [80, 600]); await touch('touchMove', gas, [130, 600]);
    await wait(m, () => TOS.input.held.a && TOS.input.stick.x > .5); await touch('touchEnd');
    await m.tap('#b-pause'); await screen(m, 'paused');
    await m.tap('#settings2'); await m.tap('#o-invert'); assert.equal(await ev(m, () => TOS.prefs.invert), true);
    await m.tap('#m-close'); await m.tap('#resume'); await screen(m, 'play');
    await m.setViewportSize({ width: 844, height: 390 }); await wait(m, () => Math.abs(TOS.R.camera.aspect - 844 / 390) < .01);
    for (const id of ['[data-act=a]', '[data-act=b]', '#b-pause', '#b-menu', '#b-classic', '#b-net']) {
      const [x, y] = await mid(id);
      assert.ok(await ev(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`);
    }
    await ev(m, () => TOS.sim.win('Done.', 2)); await screen(m, 'result');
    assert.ok(await m.isHidden('#controls'));
    await m.tap('#r-home'); await screen(m, 'hub');
    await m.reload(); await screen(m, 'title'); assert.match(await m.textContent('#record'), /1\/50 seals/);
    await m.context().close();
    console.log('touch: scrolling, steer+jump, look, cancel, text entry, apps, taps, settings, landscape, offline save OK');
  }

  if (want('live')) {
    const p1 = await open(small), p2 = await open(small);
    await enter(p1); await enter(p2);
    for (const p of [p1, p2]) await text(p, '#net', 'Live · 2');
    await ev(p2, () => Object.assign(TOS.hub.me, { x: 3, z: 30 }));
    await wait(p1, () => { const e = [...TOS.live.peers.values()][0]?.e; return e && Math.abs(e.x - 3) < .2 && Math.abs(e.z - 30) < .2; });
    await p1.waitForSelector('.lb.peer:not([hidden])');
    await p2.keyboard.press('KeyG'); await text(p1, '#toasts', 'waves at you');
    await station(p1, 'offering'); await p1.click('#prompt'); await p1.click('#offer'); await wait(p2, () => TOS.live.world.fire >= 2); await p1.click('#m-close');
    await go(p2, 'oracle'); await ev(p1, () => TOS.voice.stop()); await p2.click('#okay'); await text(p1, '#toasts', 'asked the oracle');
    await wait(p1, () => document.body.dataset.voice === 'god');
    // follow a friend into a shared world
    await go(p2, 'elephant'); await wait(p1, () => [...TOS.live.peers.values()][0].g > 8);
    await p1.click('#b-net'); await p1.click('#roster .peer button'); await ready(p1, 'elephant');
    assert.equal(await ev(p1, () => TOS.sim.seed), await ev(p2, () => TOS.sim.seed));
    await wait(p1, () => [...TOS.live.peers.values()][0].e?.m === 'elephant');
    // head to head
    await go(p1, 'tictactoe', { pvp: true }); await go(p2, 'tictactoe', { pvp: true });
    for (const p of [p1, p2]) await wait(p, () => TOS.sim.side && !TOS.sim.waiting);
    const [x, o] = (await ev(p1, () => TOS.sim.side)) === 1 ? [p1, p2] : [p2, p1];
    for (const [p, i] of [[x, 0], [o, 3], [x, 1], [o, 4], [x, 2]]) { await wait(p, () => TOS.sim.turn === TOS.sim.side); await p.keyboard.press(String(i + 1)); await wait(p, i => TOS.sim.b[i] > 0, i); }
    await screen(x, 'result'); await wait(o, () => TOS.sim.tally[1] === 1 && TOS.sim.b.every(v => !v) && TOS.sim.waiting);
    await o.click('[data-cmd=cpu]'); await wait(o, () => !TOS.sim.pvp);
    await home(x); await x.click('#b-net'); await x.click('#roster button:text("Go solo")'); await text(x, '#net', 'Solo');
    await text(o, '#net', 'Live · 1');
    await p1.context().close(); await p2.context().close();
    console.log('live: presence, movement, waves, shared fire, oracle words, joining a shared world, tic-tac-toe, leaving OK');
  }

  if (want('voice')) {
    const v = await open(desk, { offline: true });
    const packs = []; v.on('request', r => { const m = /assets\/voice\/(\w+)\.bin/.exec(r.url()); if (m) packs.push(m[1]); });
    const speaks = who => wait(v, w => document.body.dataset.voice === w && TOS.voice.cur?.src, who);
    const quiet = () => wait(v, () => !document.body.dataset.voice && !TOS.voice.busy && document.getElementById('subs').hidden);
    // help speaks on the title screen and stops when closed
    await v.click('#help'); await speaks('guide'); await v.click('#m-close'); await quiet();
    await enter(v, '#solo'); await wait(v, () => document.body.dataset.voice === 'guide' && TOS.voice.cur?.src && /Welcome, pilgrim/.test(document.getElementById('subs').textContent));
    assert.deepEqual(packs, ['hub']);
    await wait(v, () => TOS.sound.ducked);
    // the line is audible and pauses with the game
    assert.ok(await ev(v, () => TOS.voice.cur.buf.getChannelData(0).some(x => Math.abs(x) > .05)));
    await v.keyboard.press('Escape'); await screen(v, 'paused'); assert.ok(await ev(v, () => TOS.voice.paused && !TOS.voice.cur.src));
    await v.click('#settings2'); await v.fill('#o-voice', '0.5'); await v.uncheck('#o-subs');
    assert.ok(Math.abs(await ev(v, () => TOS.sound.vG.gain.value) - .55) < .01); assert.ok(await ev(v, () => document.getElementById('subs').hidden));
    await v.check('#o-subs'); await v.click('#m-close'); await v.click('#resume'); await speaks('guide'); await v.waitForSelector('#subs');
    // lore
    await station(v, 'sea'); await v.click('#prompt'); await speaks('narr'); await v.click('#m-close'); await quiet();
    // oracle, shell, library, demos
    await go(v, 'oracle'); await speaks('god'); await text(v, '#answer .greet', 'Call unto me');
    await v.keyboard.press('Shift+F7'); await wait(v, () => TOS.voice.cur?.src && TOS.voice.now === document.querySelector('#answer blockquote')?.textContent); await speaks('god');
    assert.equal(await ev(v, () => TOS.voice.now), await v.textContent('#answer blockquote'));
    await v.keyboard.press('F7'); await speaks('god'); assert.equal(await ev(v, () => TOS.voice.now), '@w:' + (await v.textContent('#answer .word')).trim());
    // a whole run of words, each lit as it is spoken
    await v.click('[data-ask=words]'); await v.click('#okay'); await wait(v, () => TOS.voice.cur?.src && TOS.voice.cur.l.run?.length === 17);
    assert.equal(await ev(v, () => TOS.voice.now), '@w:' + (await v.textContent('#answer .words')).trim());
    await wait(v, () => [...document.querySelectorAll('#answer .words span')].findIndex(e => e.classList.contains('now')) >= 1);
    await go(v, 'shell'); await shell(v, 'GodBiblePassage;'); await speaks('god');
    await shell(v, 'GodWord(4);'); await wait(v, () => TOS.voice.cur?.src && TOS.voice.cur.l.run?.length === 4);
    // hymns are sung in step with the music
    await go(v, 'jukebox'); await v.click('[data-hymn=service]'); await v.waitForSelector('.roll[data-sung=service]');
    assert.ok(await ev(v, () => { const t = TOS.sound.fg; return !!t.vox && t.vox.src.buffer.duration > t.seq.len && t.vox.src.buffer.getChannelData(0).some(x => Math.abs(x) > .05); }));
    await v.click('[data-r="9"]'); assert.ok(await ev(v, () => !TOS.voice.busy));
    await ev(v, () => { TOS.sound.fg.t0 -= 30; }); await speaks('god');
    assert.equal('God says… ' + (await ev(v, () => TOS.voice.now)).slice(3), await v.textContent('.reward'));
    await v.click('#jb-next'); await wait(v, () => document.querySelector('.roll').dataset.sung && !TOS.voice.busy);
    await v.click('#jb-sing'); await wait(v, () => TOS.sound.fg && !TOS.sound.fg.vox && !TOS.sound.fg.wait && !document.querySelector('.roll').dataset.sung);
    await v.click('[data-r="8"]'); await speaks('god');
    await v.click('#jb-sing'); await wait(v, () => TOS.sound.fg?.vox); await v.click('#jb-play'); assert.ok(await ev(v, () => !TOS.sound.fg));
    await go(v, 'library'); await speaks('guide'); assert.match(await ev(v, () => [...CSS.highlights.get('reading')][0].toString()), /Welcome to TempleOS/); await v.click('#listen'); await quiet(); await text(v, '#listen', 'Listen');
    await v.click('#next-doc'); assert.ok(await ev(v, () => !TOS.voice.busy)); await v.click('#listen'); await speaks('guide');
    await go(v, 'demos'); await speaks('guide'); await v.click('#app-close'); await screen(v, 'hub');
    // AfterEgypt
    await go(v, 'egypt'); await speaks('narr');
    await go(v, 'egypt', { scene: 'camp' }); await ev(v, () => { const g = TOS.sim, s = g.spots.find(e => e.deed === 'court'); Object.assign(g.me, { x: s.x, z: s.z + 4 }); });
    await speaks('aaron'); await text(v, '#subs b', 'Aaron');
    await go(v, 'egypt', { scene: 'court' }); await speaks('narr'); await v.click('#simui [data-cmd="0"]'); await wait(v, () => /Mercy/.test(TOS.voice.now)); await speaks('aaron');
    await go(v, 'egypt', { scene: 'horeb' }); await ev(v, () => { const g = TOS.sim; g.oracle.bits = () => 1; Object.assign(g.me, { x: g.bush.x + 1, z: g.bush.z + 1 }); });
    await speaks('god'); await wait(v, () => document.getElementById('card').className === 'god');
    await ev(v, () => { TOS.sim.talkT = 14.1; TOS.voice.stop(); }); await wait(v, () => TOS.voice.cur?.src && TOS.voice.cur.l.run?.length === 16); await text(v, '#card', 'God says'); await tidy(v, 'bush');
    await go(v, 'egypt', { scene: 'comics' }); await v.waitForSelector('.strip p.now'); await v.click('#simui [data-cmd=again]'); await v.waitForSelector('.strip p.now');
    await v.click('#simui [data-cmd=done]'); await quiet();
    // a game and its result
    await go(v, 'rawhide'); await speaks('cowboy');
    await ev(v, () => TOS.sim.win('Done.', 2)); await screen(v, 'result'); await speaks('cowboy'); await text(v, '#subs', 'corral');
    await v.click('#r-home'); await screen(v, 'hub');
    // turning voices off silences them
    await v.click('#b-pause'); await v.click('#settings2'); await v.fill('#o-voice', '0'); await v.click('#m-close'); await v.click('#resume');
    await quiet();
    // words shown nowhere else remain as subtitles
    await go(v, 'egypt', { scene: 'camp' }); await ev(v, () => { const g = TOS.sim, s = g.spots.find(e => e.deed === 'map'); Object.assign(g.me, { x: s.x, z: s.z + 4 }); });
    await text(v, '#subs', 'How much farther'); assert.ok(await ev(v, () => TOS.voice.cur.mute && !TOS.voice.cur.src));
    await go(v, 'library'); await quiet(); assert.ok(await v.isHidden('#listen'));
    await go(v, 'jukebox'); assert.ok(await v.isHidden('#jb-sing')); await v.click('#jb-play'); await v.waitForSelector('.lyrics span.on'); assert.ok(await ev(v, () => !TOS.sound.fg.vox));
    assert.ok(['egypt', 'comics', 'games', 'demos', 'docs0'].every(p => packs.includes(p)) && packs.some(p => p.startsWith('words')) && packs.some(p => p.startsWith('hymns')) && !packs.includes('docs6'), packs.join());
    await v.context().close();
    console.log('voice: narration, subtitles, pause, volume, oracle words, sung hymns, library, cast, comics, results, per-chapter loading OK');
  }

  if (want('resume')) {
    const r = await open(small, { offline: true });
    const again = async () => { await r.reload(); await screen(r, 'title'); await wait(r, () => window.TOS); };
    assert.ok(await r.isHidden('#continue'));
    await enter(r, '#solo');
    // a place in the temple
    await ev(r, () => Object.assign(TOS.hub.me, { x: 6, z: 50 })); await again(); await enter(r, '#solo');
    assert.ok(await ev(r, () => Math.hypot(TOS.hub.me.x - 6, TOS.hub.me.z - 50) < .5));
    // a library page and shell history
    await go(r, 'shell'); await shell(r, '6*7;'); await text(r, '#term-out', '=42');
    await go(r, 'library'); await r.click('[data-doc=charter]'); await again();
    await text(r, '#continue', 'Continue: Library'); await r.click('#continue'); await r.waitForSelector('#doc[data-doc=charter]');
    assert.equal(await r.textContent('#net'), 'Solo');
    await go(r, 'shell'); await r.press('#term-in', 'ArrowUp'); assert.equal(await r.inputValue('#term-in'), '6*7;');
    // a game in progress
    await go(r, 'elephant'); await r.keyboard.down('KeyW'); await wait(r, () => TOS.sim.t > 3.5); await r.keyboard.up('KeyW');
    await r.keyboard.press('Escape'); await screen(r, 'paused');
    const was = await ev(r, () => [TOS.sim.t, TOS.sim.me.x, TOS.sim.me.z, TOS.sim.seed]);
    await again(); await r.click('#continue'); await screen(r, 'paused'); await text(r, '#p-title', 'Welcome back');
    assert.deepEqual(await ev(r, () => [TOS.sim.t, TOS.sim.me.x, TOS.sim.me.z, TOS.sim.seed]), was);
    await r.click('#resume'); await wait(r, t => TOS.sim.t > t + .2, was[0]);
    await r.click('#b-pause'); await r.click('#leave'); await screen(r, 'hub');
    await r.keyboard.press('Tab'); await text(r, '.tile[data-id=elephant]', 'In progress'); await r.click('.tile[data-id=elephant]'); await screen(r, 'paused');
    await r.click('#restart'); await ready(r, 'elephant'); assert.ok(await ev(r, () => TOS.sim.t < 3 && !TOS.place.run));
    // AfterEgypt
    await go(r, 'egypt', { scene: 'camp' }); await ev(r, () => { TOS.sim.finish('water'); }); await wait(r, () => TOS.sim.day === 2 && document.body.dataset.loading === '0');
    await again(); await r.click('#continue'); await ready(r, 'egypt'); assert.deepEqual(await ev(r, () => [TOS.sim.scene, TOS.sim.day, [...TOS.sim.done]]), ['camp', 2, ['water']]);
    await r.context().close();
    console.log('resume: temple position, library page, shell history, a game in progress, AfterEgypt OK');
  }

  if (want('layout')) {
    for (const [name, o] of [['desktop', desk], ['phone', phone], ['landscape', { ...phone, viewport: { width: 844, height: 390 } }], ['tablet', { ...phone, viewport: { width: 820, height: 1180 } }]]) {
      const l = await open(o, { offline: true }); await enter(l, '#solo', o.hasTouch ? 'tap' : 'click');
      await l.waitForSelector('#subs'); await station(l, 'sea'); await tidy(l, name + ' hub');
      for (const [id, scene] of [['egypt', 'court'], ['egypt', 'quail'], ['egypt', 'comics'], ['vocab'], ['tothefront'], ['logic'], ['digits']]) {
        await go(l, id, scene ? { scene } : {}); await tidy(l, `${name} ${scene || id}`);
      }
      await go(l, 'egypt', { scene: 'camp' }); await ev(l, () => TOS.input.cmd('help')); await l.waitForSelector('#simui.dialog'); await tidy(l, name + ' help');
      await l.context().close();
    }
    console.log('layout: text stays at the edges on desktop, phone, landscape and tablet OK');
  }

  // Safari's engine, when Playwright's WebKit is installed
  if (only ? want('webkit') : process.env.WEBKIT) {
    const wk = await webkit.launch();
    try {
      for (const d of ['iPhone 13', 'iPad Mini']) {
        const ctx = await wk.newContext({ ...devices[d], deviceScaleFactor: 1 }), w = await ctx.newPage(); w.setDefaultTimeout(60000);
        w.on('pageerror', e => errors.push(e.message));
        await w.route(/\/(sdk|realtime)\//, r => r.abort());
        await w.goto(url + '?debug&q=min'); await screen(w, 'title'); await enter(w, '#solo', 'tap');
        assert.ok(await ev(w, () => TOS.input.touch));
        await wait(w, () => TOS.voice.count > 0); await tidy(w, d);
        await station(w, 'shell'); await w.tap('[data-act=a]'); await ready(w, 'shell');
        await w.tap('#term-in'); await w.keyboard.type('2+2;'); await w.tap('#term-run'); await text(w, '#term-out', 'ans=0x4=4');
        await w.tap('#app-close'); await screen(w, 'hub');
        await w.tap('#b-menu'); await w.tap('.tile[data-id=tictactoe]'); await ready(w, 'tictactoe');
        await w.touchscreen.tap(...await spot(w, 0, .15, 0)); await wait(w, () => TOS.sim.b[4] === 1);
        await w.tap('#b-pause'); await w.tap('#leave'); await screen(w, 'hub');
        await ctx.close();
      }
      // the richer shaders compile here too
      const ctx = await wk.newContext({ viewport: { width: 320, height: 180 } }), w = await ctx.newPage(); w.setDefaultTimeout(120000);
      w.on('pageerror', e => errors.push(e.message)); w.on('console', m => { if (m.type() === 'error' && /THREE|WebGL|shader/i.test(m.text())) errors.push(m.text().slice(0, 600)); });
      await w.goto(url + '?trailer=1&q=high'); await wait(w, () => window.__TRAILER__);
      for (const [id, opts] of [['hub', {}], ['castle', {}], ['egypt', { scene: 'camp' }]]) {
        const bad = await ev(w, async ([id, opts]) => { await __TRAILER__.setup(id, { opts }); await __TRAILER__.step(.1); return __TRAILER__.R.r.info.programs.filter(p => p.diagnostics && !p.diagnostics.runnable).length; }, [id, opts]);
        assert.equal(bad, 0, id);
      }
      await ctx.close();
    } finally { await wk.close(); }
    console.log('webkit: iPhone and iPad, and the full set of shaders OK');
  }

  if (want('quality')) {
    const q = await open({ viewport: { width: 480, height: 270 } }, { query: '?debug', offline: true });
    q.setDefaultTimeout(120000);
    // draw one frame now and report what ran and how bright the picture is
    const look = () => ev(q, () => {
      const { R, view } = TOS; view.render(.016);
      const gl = R.r.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
      let sum = 0, sq = 0, n = 0; for (let i = 0; i < px.length; i += 4 * 7) { const v = (px[i] + px[i + 1] + px[i + 2]) / 3; sum += v; sq += v * v; n++; }
      const d = { ...R.canvas.dataset }, mean = sum / n;
      return { ...d, fx: d.fx.split(' ').filter(Boolean), mean, spread: Math.sqrt(Math.max(0, sq / n - mean * mean)), hdr: R.post.hdr, fog: R.post.look.fog[0], cover: view.cover?.count || 0, seats: view.contacts?.n || 0 };
    });
    const tier = async t => { await q.selectOption('#o-q', t); await wait(q, t => TOS.R.tier === t && TOS.R.canvas.dataset.tier === t && document.body.dataset.loading === '0' && TOS.view.scene, t); };
    const seen = (l, what) => { assert.equal(l.lit, 'hdri', what); assert.ok(l.mean > 8 && l.mean < 245 && l.spread > 6, `${what}: flat picture ${l.mean} ${l.spread}`); };
    let l = await look(); seen(l, 'min'); assert.deepEqual(l.fx, []); assert.ok(l.clutter > 0 && l.decals > 0 && l.seats > 0);
    await q.click('#settings'); await tier('low');
    l = await look(); seen(l, 'low'); assert.equal(l.relief, 'pom'); assert.ok(l.fx.includes('ao') && l.fx.includes('bloom') && !l.fx.includes('dof'), l.fx.join());
    await q.click('#m-close'); await enter(q, '#solo');
    await go(q, 'dungen'); await q.click('#b-pause'); await q.click('#settings2'); await tier('high');
    l = await look(); seen(l, 'high'); assert.equal(l.relief, 'cut'); assert.ok(l.fog > 0);
    for (const f of l.hdr ? ['ao', 'contact', 'gi', 'vol', 'dof', 'bloom'] : ['ao', 'contact', 'bloom']) assert.ok(l.fx.includes(f), `high lacks ${f}`);
    await q.fill('#o-dof', '0'); l = await look(); assert.ok(!l.fx.includes('dof') && l.dof === '0');
    await q.fill('#o-dof', '1');
    await q.click('#o-classic'); l = await look(); assert.deepEqual(l.fx, []); await q.click('#o-classic');
    await q.click('#m-close'); await q.click('#resume'); await screen(q, 'play');
    for (const [id, o] of [['egypt', { scene: 'camp' }], ['varoom'], ['tictactoe'], ['xcaliber']]) { await go(q, id, o); l = await look(); seen(l, id); assert.ok(l.clutter > 0, id); }
    await q.click('#b-pause'); await q.click('#settings2'); await tier('medium'); l = await look(); seen(l, 'medium'); assert.ok(!l.fx.includes('gi'));
    await q.context().close();
    console.log('quality: tiers, relief, clutter, light and lens effects, depth of field setting, classic mode OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => {
      const A = window.__TRAILER__, s0 = await A.setup('zoneout', { seed: 4, skip: 3, hud: true });
      await A.skip(2); for (let i = 0; i < 5; i++) await A.step(1 / 10);
      return { dt: A.sim.t - s0.t, pose: A.sim.pose(), score: A.sim.score, cues: A.cues().map(c => c.n) };
    });
    const one = await shoot(), two = await shoot();
    assert.ok(Math.abs(one.dt - 2.5) < .05); assert.deepEqual(one, two); assert.deepEqual(net, []);
    assert.ok(await f.evaluate(async () => (await __TRAILER__.music('theme', .5)).length > 1000 && __TRAILER__.app('oracle')));
    assert.ok(await f.evaluate(async () => { const l = await __TRAILER__.voice('"Trust Me!"'); __TRAILER__.sub('"Trust Me!"'); return l.who === 'god' && l.pcm.length > 1000 && !document.getElementById('subs').hidden; }));
    assert.ok(await f.evaluate(async () => (await __TRAILER__.hymn('exalt', .5)).length > 1000 && (await __TRAILER__.voice('@w:light glory')).who === 'god'));
    console.log('capture: deterministic and offline OK');
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
