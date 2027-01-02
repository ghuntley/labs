// Real keyboard, mouse and multi-touch input, voices, two live profiles,
// leaderboard, saved progress, offline play and deterministic capture.
// Needs an empty serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.FOREVER_WAR_URL ?? 'http://localhost:8766/games/forever-war/';
const only = process.env.ONLY;
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.env.GL_ARGS?.split(' ') ?? [])] });
const errors = [];
const desk = { viewport: { width: 1280, height: 720 } };
const small = { viewport: { width: 800, height: 450 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };

async function open(opts = desk, { offline = false, query = '?debug&q=min' } = {}) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  p.setDefaultTimeout(60000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query);
  if (!query.includes('trailer')) { await screen(p, 'title'); await wait(p, () => window.FW && !document.body.dataset.loading); }
  return p;
}
const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const state = (p, s) => p.waitForSelector(`body[data-state=${s}]`, { state: 'attached' });
const wait = (p, fn, arg, timeout) => p.waitForFunction(fn, arg, { timeout }).catch(async e => {
  console.error(String(fn), await p.evaluate(() => window.FW && JSON.stringify({ screen: FW.screen, state: FW.dir?.state, bi: FW.dir?.bi, saw: window.saw, input: [FW.input.enabled, FW.input.held, FW.input.device], p: FW.dir?.sim && (({ x, z, hp, heat, lock, st }) => ({ x, z, hp, heat, lock, st }))(FW.dir.sim.p), net: FW.link?.status })).catch(() => ''));
  throw e;
});
const ev = (p, fn, arg) => p.evaluate(fn, arg);
// Jump to the first beat of a chapter matching a kind.
const go = async (p, ch, kind, want) => {
  await ev(p, ([ch, kind]) => { const ci = FW.CHAPTERS.findIndex(c => c.id === ch); FW.play(ci, FW.CHAPTERS[ci].beats.findIndex(b => (b.t || b.kind || b.k) === kind)); }, [ch, kind]);
  await screen(p, 'play'); await wait(p, ch => FW.dir?.ch.id === ch && FW.dir.bi >= 0, ch); await state(p, want);
};
const fight = async (p, ch = 'fireteam') => {
  await go(p, ch, 'fight', 'do');
  await ev(p, () => { const s = FW.dir.sim, emit = s.emit.bind(s); s.god = true; for (const e of s.ents) { e.fights = false; if (e.team === 'foe') e.hp = e.maxHp = 5000; } window.saw = {}; s.emit = (t, d) => { saw[t] = (saw[t] || 0) + 1; emit(t, d); }; });
};
const saw = (p, t) => wait(p, t => window.saw[t] > 0, t);
// Put a passive target straight ahead of the camera.
const target = (p, d = 12) => ev(p, d => {
  const s = FW.dir.sim, y = FW.view.cam.yaw;
  for (const e of s.foes()) e.cd = 1e9;
  const e = s.spawn('robot', s.p.x + Math.sin(y) * d, s.p.z + Math.cos(y) * d, { hp: 400, wave: true }); e.cd = 1e9; e.d = { ...e.d, weak: null }; window.tgt = e; return e.id;
}, d);
const finish = p => ev(p, () => { const d = FW.dir; d.skip(); return new Promise(r => setTimeout(r, 50)).then(() => { d.mode = null; d.line = null; d.host.line(null, d); d.host.card(null, d); d.host.ended({ k: 'task' }); d.host.ended({ k: 'cmd' }); d.finish(); }); });
const want = k => !only || only.split(',').includes(k);

try {
  if (want('desk')) {
    const a = await open();
    assert.equal(await ev(a, () => !!FW.sound.ctx), false, 'no audio before a gesture');
    await a.click('#settings');
    await a.fill('#o-shake', '0'); await a.fill('#o-voice', '0.8');
    await a.click('#k-rally'); await a.keyboard.press('KeyV');
    assert.match(await a.textContent('#k-rally'), /V/);
    await a.selectOption('#o-quality', 'low'); assert.equal(await a.getAttribute('#scene', 'data-quality'), 'min'); // ?q= pins it
    await a.keyboard.press('Escape'); await wait(a, () => !document.querySelector('dialog[open]'));
    await a.uncheck('#online');

    // voiced opening
    await ev(a, () => { FW.T.voiceCardGapS = 3; });
    await a.click('#play'); await state(a, 'card');
    assert.equal(await a.textContent('#net'), 'Solo');
    assert.equal(await ev(a, () => FW.view.opt.shake), 0);
    await wait(a, () => FW.voice.pack?.id === 'missouri' && FW.voice.played === 1 && FW.sound.isUnder);
    assert.ok(Math.abs(await ev(a, () => FW.sound.voiceBus.gain.value - 0.8 * FW.T.voiceGain)) < 0.01);
    await wait(a, () => FW.sound.cur?.name === 'calm');
    if (await ev(a, () => FW.dir.state === 'card')) await a.keyboard.press('Space');
    await state(a, 'talk');
    await wait(a, () => FW.voice.played === 2 && document.getElementById('talk').classList.contains('speaking'));
    const first = await a.textContent('#line');
    await wait(a, f => document.getElementById('line').textContent !== f, first); // runs on by itself
    await a.keyboard.press('KeyT'); assert.equal(await a.getAttribute('#autotalk', 'aria-pressed'), 'false');
    const n = await ev(a, () => FW.voice.played);
    await a.click('#replay'); await wait(a, n => FW.voice.played === n + 1, n);
    await a.keyboard.press('Escape'); await screen(a, 'paused');
    assert.ok(await ev(a, () => FW.voice.main.held && !FW.sound.isUnder));
    await a.keyboard.press('Escape'); await state(a, 'talk'); await wait(a, () => FW.voice.main.cur?.src);
    await a.keyboard.press('KeyJ'); await a.click('.listen'); await wait(a, () => FW.voice.side.cur?.src);
    await a.click('#dlg-journal [data-close]'); await screen(a, 'play'); assert.ok(await ev(a, () => !FW.voice.side.busy));
    await a.click('#skiptalk'); await a.waitForSelector('#choices button');
    await a.click('#choices button'); await wait(a, () => FW.dir.line?.said && FW.save.trust === 53);
    await a.keyboard.press('KeyT');

    // walking and interacting
    await ev(a, () => FW.choose(0)); await state(a, 'do');
    const at = await ev(a, () => ({ x: FW.dir.sim.p.x, z: FW.dir.sim.p.z }));
    await a.keyboard.down('KeyW'); await wait(a, o => Math.hypot(FW.dir.sim.p.x - o.x, FW.dir.sim.p.z - o.z) > 0.8, at); await a.keyboard.up('KeyW');
    const yaw = await ev(a, () => FW.view.cam.yaw);
    await a.keyboard.down('ArrowLeft'); await wait(a, y => FW.view.cam.yaw > y + 0.3, yaw); await a.keyboard.up('ArrowLeft');
    await ev(a, () => { const s = FW.dir.sim, it = s.items[0]; s.place({ x: it.x, z: it.z, yaw: 0 }); });
    await a.waitForSelector('#prompt'); await a.keyboard.down('KeyE'); await wait(a, () => FW.dir.sim.obj.n === 1); await a.keyboard.up('KeyE');
    await wait(a, () => FW.ui.radioOn && document.querySelector('#radio .nar'));
    await a.click('#pause'); await a.click('#quit'); await screen(a, 'title');
    assert.equal(await a.textContent('#playlabel'), 'Continue');
    await a.reload(); await screen(a, 'title'); await wait(a, () => window.FW);
    await a.click('#play'); await state(a, 'do'); assert.equal(await ev(a, () => FW.dir.bi), 4);

    // fighting
    await a.click('#pause'); await a.click('#quit'); await screen(a, 'title');
    await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close');
    await a.click('#chapters'); assert.equal(await a.locator('#chlist button').count(), 27);
    await a.click('[data-ch=fireteam]'); await state(a, 'card');
    await fight(a);
    await a.keyboard.down('ShiftLeft'); await a.keyboard.down('KeyS'); await wait(a, () => FW.dir.sim.p.sprint); await a.keyboard.up('KeyS'); await a.keyboard.up('ShiftLeft');
    await a.keyboard.press('Space'); await saw(a, 'jump');
    await wait(a, () => FW.dir.sim.p.ground);
    await a.keyboard.press('KeyQ'); await saw(a, 'dodge');
    await a.keyboard.press('KeyV'); await saw(a, 'rally');
    await wait(a, () => FW.dir.sim.p.dodgeT <= 0);
    await target(a);
    await a.keyboard.down('KeyF'); await wait(a, () => tgt.hp < 395); await a.keyboard.up('KeyF');
    await a.keyboard.press('KeyG'); await wait(a, () => FW.dir.sim.p.nades === 3);
    // mouse look and fire
    await ev(a, () => { FW.input.wantLock = false; FW.dir.sim.p.heat = FW.dir.sim.p.lock = 0; });
    const y2 = await ev(a, () => FW.view.cam.yaw);
    await a.mouse.move(640, 360); await a.mouse.down(); await a.mouse.move(700, 360, { steps: 5 });
    await wait(a, y => FW.view.cam.yaw < y - 0.05 && FW.dir.sim.beam, y2); await a.mouse.up();
    await a.keyboard.press('Escape'); await screen(a, 'paused');
    const frozen = await ev(a, () => FW.dir.sim.t); await a.waitForTimeout(400); assert.equal(await ev(a, () => FW.dir.sim.t), frozen);
    await a.click('#resume'); await screen(a, 'play');
    // death and retry
    await ev(a, () => { const s = FW.dir.sim; s.god = false; s.p.hp = 1; s.p.mercy = 0; s.hurt(50, 'a test'); });
    await screen(a, 'dead'); assert.match(await a.textContent('#deadwhy'), /a test/);
    await a.click('#retry'); await state(a, 'do'); await wait(a, () => FW.dir.sim.p.hp === 100 && FW.dir.tries === 1);
    await finish(a); await screen(a, 'debrief');
    assert.ok(+(await a.getAttribute('#debrief', 'data-score')) >= 100);
    await a.click('#dgo'); await wait(a, () => FW.dir.ch.id === 'darkside' && FW.dir.state === 'card');
    await a.keyboard.press('Escape'); await a.click('#quit'); await screen(a, 'title');
    await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close');
    await a.reload(); await screen(a, 'title');
    assert.match(await a.textContent('#chsub'), /1 of 27/);
    await a.click('#journal'); assert.match(await a.textContent('#jbody'), /Fire Team A/);
    await a.context().close();
    console.log('desktop: voices, settings, remap, keys, mouse, combat, death, retry, debrief, leaderboard, persistence OK');
  }

  if (want('modes')) {
    const a = await open(desk, { offline: true });
    await a.click('#help'); await a.click('#dlg-help [data-close]');
    await go(a, 'charon', 'ride', 'ride');
    await a.keyboard.down('KeyD'); await wait(a, () => FW.dir.mode.x < -1); await a.keyboard.up('KeyD');
    await a.keyboard.down('ShiftLeft'); await wait(a, () => FW.dir.mode.thr > 1.2); await a.keyboard.up('ShiftLeft');
    await go(a, 'heaven', 'transit', 'transit');
    await a.keyboard.down('KeyS'); await wait(a, () => FW.dir.mode.c < -0.8 && FW.dir.mode.acc > 0); await a.keyboard.up('KeyS');
    await ev(a, () => { FW.dir.mode.acc = 0.6; FW.dir.mode.t = FW.dir.mode.dur; });
    await wait(a, () => FW.save.drift > 5500);
    await go(a, 'darkside', 'cmd', 'cmd');
    await wait(a, () => FW.dir.mode.foes.length > 0);
    await a.click('#cmdfire'); await wait(a, () => FW.dir.mode.lasers.some(l => l.cd > 0));
    await a.click('#cmdshield'); await wait(a, () => FW.dir.mode.shield > 0);
    await go(a, 'hyattsville', 'code', 'task');
    await a.keyboard.press('Digit9'); await a.click('.keys.pad button:text-is("0")'); await wait(a, () => FW.dir.state !== 'task');
    await go(a, 'charon', 'seq', 'task');
    for (const i of await ev(a, () => FW.dir.mode.order)) await a.locator('#tbody .keys button').nth(i).click();
    await wait(a, () => FW.dir.mode?.kind === 'gauge');
    await ev(a, () => { FW.dir.mode.zone = 3; FW.dir.mode.need = 2; }); await wait(a, () => FW.dir.mode.cool <= 0);
    await a.click('#tact'); await wait(a, () => FW.dir.mode.n === 1);
    await a.click('#pause'); await a.click('#skipobj'); await state(a, 'do');
    await go(a, 'homecoming', 'pick', 'task');
    await a.locator('#tbody .item').first().click(); await wait(a, () => document.querySelectorAll('#tbody .item[aria-pressed=true]').length === 1);
    await a.context().close();
    console.log('modes: ride, transit drift, command table, keypad, sequence, gauge, provisions, skip OK');
  }

  if (want('touch')) {
    const m = await open(phone, { offline: true });
    const cdp = await m.context().newCDPSession(m);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const mid = async (sel, id = 1) => { const b = await m.locator(sel).boundingBox(); assert.ok(b.width >= 44 && b.height >= 44, sel); return [b.x + b.width / 2, b.y + b.height / 2, id]; };
    const swipe = async () => { await touch('touchStart', [195, 650]); for (let y = 640; y > 250; y -= 20) await touch('touchMove', [195, y]); await touch('touchEnd'); };
    await m.tap('#help'); await m.waitForSelector('#dlg-help[open]');
    await swipe(); await wait(m, () => document.querySelector('#dlg-help .scroll').scrollTop > 50);
    await m.tap('#dlg-help [data-close]');
    await m.tap('#chapters'); await screen(m, 'select');
    await swipe(); await wait(m, () => document.getElementById('chlist').scrollTop > 50);
    await m.tap('#selback');
    await ev(m, () => { FW.T.voiceCardGapS = FW.T.voiceGapS = 60; });
    await m.tap('#play'); await state(m, 'card');
    await wait(m, () => document.getElementById('net').textContent === 'Offline');
    await m.tap('#knext'); await state(m, 'talk');
    await m.tap('#autotalk'); assert.equal(await ev(m, () => FW.prefs.autoTalk), false);
    await m.tap('#skiptalk'); await m.tap('#choices button >> nth=1');
    await m.tap('#next'); await state(m, 'do');
    await ev(m, () => { const s = FW.dir.sim, it = s.items[1]; s.place({ x: it.x, z: it.z, yaw: 0 }); });
    await m.tap('#t-use'); await wait(m, () => FW.dir.sim.obj.n === 1);

    await fight(m);
    const fire = await mid('#t-fire', 2), alt = await mid('#t-alt', 3);
    await touch('touchStart', [80, 650]); await touch('touchMove', [100, 650]); await touch('touchMove', [120, 650]);
    await touch('touchStart', [120, 650], fire);
    await wait(m, () => FW.input.stick.x > 0.5 && FW.dir.sim.beam && FW.dir.sim.p.speed > 1);
    const y = await ev(m, () => FW.view.cam.yaw);
    await touch('touchMove', [120, 650], [fire[0] - 30, fire[1], 2]); await wait(m, y => FW.view.cam.yaw > y + 0.05, y);
    await touch('touchStart', [120, 650], [fire[0] - 30, fire[1], 2], alt); await wait(m, () => FW.dir.sim.p.nades === 3);
    await touch('touchEnd');
    await wait(m, () => !FW.dir.sim.beam && FW.input.stick.id === null && !FW.input.held.fire && FW.input.lookId === null);
    await m.tap('#t-dodge'); await saw(m, 'dodge');
    await touch('touchStart', [80, 650]); await touch('touchMove', [120, 610]); await touch('touchCancel');
    await wait(m, () => FW.input.stick.x === 0 && !document.getElementById('stick').classList.contains('live'));
    const y3 = await ev(m, () => FW.view.cam.yaw);
    await touch('touchStart', [300, 400]); await touch('touchMove', [330, 400]); await touch('touchMove', [350, 400]); await touch('touchEnd');
    await wait(m, y => FW.view.cam.yaw < y - 0.1, y3);
    assert.equal(await ev(m, () => visualViewport.scale), 1);
    await m.tap('#pause'); await screen(m, 'paused');
    await m.tap('#settings2'); await m.tap('#o-invert'); assert.equal(await ev(m, () => FW.prefs.invert), true);
    await m.tap('#dlg-settings [data-close]'); await m.tap('#resume'); await screen(m, 'play');
    await m.setViewportSize({ width: 844, height: 390 }); await wait(m, () => document.getElementById('hudc').width === 844);
    for (const id of ['#t-fire', '#t-alt', '#t-dodge', '#t-jump', '#t-rally', '#pause', '#journalbtn']) {
      const [x, yy] = await mid(id);
      assert.ok(await ev(m, ([id, x, yy]) => document.querySelector(id).contains(document.elementFromPoint(x, yy)), [id, x, yy]), `${id} reachable in landscape`);
    }
    await go(m, 'charon', 'hold', 'task');
    const h = await mid('#tbody button'); await touch('touchStart', h); await wait(m, () => FW.dir.mode.v > 0.2); await touch('touchEnd');
    await wait(m, () => !FW.dir.mode.held);
    await m.tap('#pause'); await m.tap('#skipobj'); await screen(m, 'play');
    await wait(m, () => ['talk', 'do', 'ride', 'card'].includes(FW.dir.state));
    await finish(m); await screen(m, 'debrief'); await m.waitForTimeout(500);
    assert.ok(await m.isHidden('#touch'));
    await m.tap('#dquit'); await screen(m, 'title');
    await m.context().close();
    console.log('touch: scrolling, dialogue, interact, move+fire+aim+grenade, dodge, cancel, settings, landscape, hold task, offline OK');
  }

  if (want('live')) {
    const p1 = await open(small), p2 = await open(small);
    for (const p of [p1, p2]) await p.click('#online'); // a gesture, then back on
    for (const p of [p1, p2]) await p.click('#online');
    await fight(p1); await wait(p1, () => FW.link.status === 'live');
    await fight(p2);
    for (const p of [p1, p2]) await p.waitForSelector('#net:text("Live · 2 soldiers")');
    await wait(p1, () => [...FW.pres.peers.values()].some(Boolean) && FW.dir.sim.peers.size === 1);
    await ev(p2, () => { FW.dir.sim.p.x += 6; });
    const x = await ev(p2, () => FW.dir.sim.p.x);
    await wait(p1, x => Math.abs([...FW.link.peers.values()][0].x - x) < 0.5, x);
    await ev(p1, () => { const s = FW.dir.sim, f = s.peerFire.bind(s); s.peerFire = (...a) => { window.lent = true; return f(...a); }; });
    await p2.keyboard.down('KeyF'); await wait(p1, () => window.lent); await p2.keyboard.up('KeyF');
    await p2.waitForTimeout(1600);
    await p2.keyboard.press('KeyX'); await wait(p1, () => FW.dir.sim.p.buff > 0);
    await wait(p1, () => /rallied the line/.test(document.getElementById('feed').textContent));
    await ev(p1, () => FW.link.contribute(30)); await ev(p2, () => FW.link.contribute(30));
    await wait(p1, () => FW.link.meter >= 0.49);
    await ev(p1, () => { const f = FW.link.on.supply; FW.link.on.supply = () => { window.supplied = true; f(); }; });
    for (let i = 0; i < 12 && !(await ev(p1, () => window.supplied)); i++) { await p1.waitForTimeout(4000); await ev(p1, () => FW.link.contribute(16)); await ev(p2, () => FW.link.contribute(16)); }
    await wait(p1, () => window.supplied);
    await go(p2, 'home', 'go', 'do');
    await wait(p1, () => /3143/.test(document.getElementById('roster').textContent) && FW.pres.peers.size === 0);
    await p1.keyboard.press('Escape'); await p1.click('#muster button');
    await wait(p1, () => FW.dir.ch.id === 'home' && FW.dir.state === 'transit');
    assert.equal(await ev(p1, () => FW.progress.data.ch), 2, 'mustering keeps your own checkpoint');
    await p2.context().close();
    await wait(p1, () => FW.link.peers.size === 0);
    await p1.context().close();
    console.log('strike force: presence, movement, lent fire, rally, dispatch, resupply, muster, leave OK');
  }

  if (want('text')) {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    const q = await open({ viewport: { width: 480, height: 270 } }, { query: '?debug', offline: true });
    await q.click('#settings'); await q.selectOption('#o-quality', 'low');
    await wait(q, () => FW.R.q.name === 'low' && FW.R.post); await q.click('#dlg-settings [data-close]');
    await go(q, 'missouri', 'free', 'do'); await q.waitForTimeout(1000);
    await q.context().close();
    console.log('text entry and live quality switching OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => {
      const A = window.__TRAILER__, s0 = await A.setup({ ch: 'siege', find: 'fight', seed: 4, skip: 2, hud: true });
      A.skip(3); A.step(1 / 60);
      return { dt: A.state().t - s0.t, s: A.state(), cues: A.cues().map(c => c.name) };
    });
    const one = await shoot(), two = await shoot();
    assert.ok(Math.abs(one.dt - 3) < 0.05); assert.deepEqual(one, two); assert.deepEqual(net, []);
    assert.ok(await ev(f, async () => { const A = window.__TRAILER__, l = A.lines('siege')[0]; return (await A.voice('siege', l.who, l.text))?.dur > 0 && A.sfx('zap').pcm.length > 100; }));
    console.log('capture: deterministic and offline OK');
  }

  if (want('render')) {
    // Every shader path of the full renderer compiles and draws a lit frame.
    const g = await open({ viewport: { width: 320, height: 180 } }, { query: '?trailer=1&q=high' });
    await wait(g, () => window.__TRAILER__);
    for (const [ch, find] of [['charon', 'do'], ['london', 'trike'], ['london', 'Dinner'], ['major', 'do'], ['heaven', 'Hunt the shark'], ['tet2', 'Assault the Tauran']]) {
      const r = await ev(g, async ([ch, find]) => {
        const A = window.__TRAILER__; await A.setup({ ch, find, skip: 0.5, warm: 0.5 }); A.step(1 / 60); A.step(1 / 60);
        const gl = A.R.r.getContext(), px = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
        gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, gl.UNSIGNED_BYTE, px);
        let sum = 0, sq = 0; for (let i = 0; i < px.length; i += 4) { const v = (px[i] + px[i + 1] + px[i + 2]) / 3; sum += v; sq += v * v; }
        const n = px.length / 4, mean = sum / n;
        return { mean, sd: Math.sqrt(Math.max(0, sq / n - mean * mean)), post: !!A.R.post, bad: A.R.r.info.programs.filter(p => p.diagnostics && !p.diagnostics.runnable).length };
      }, [ch, find]);
      assert.ok(r.post && !r.bad && r.mean > 8 && r.mean < 245 && r.sd > 5, `${ch} ${find}: ${JSON.stringify(r)}`);
    }
    await g.context().close();
    console.log('render: relief, lighting and post-processing draw on high OK');
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
