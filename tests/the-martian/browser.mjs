// Real keyboard, mouse and multi-touch input, two live profiles, leaderboard,
// offline play, layout on phones, tablets and desktops, WebKit, rendering levels and deterministic capture.
// Needs an empty serve-realtime, CHROME and playwright-core on NODE_PATH.
// ONLY=webkit also needs Playwright's WebKit build.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { inspect } from './layout.mjs';
const { chromium, webkit, devices } = createRequire(import.meta.url)('playwright-core');
const url = process.env.MARTIAN_URL ?? 'http://localhost:8766/games/the-martian/';
const only = process.env.ONLY;
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
const desk = { viewport: { width: 1280, height: 720 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };

async function open(opts = desk, { offline = false, query = '?debug&q=min', on = browser } = {}) {
  const ctx = await on.newContext(opts), p = await ctx.newPage();
  p.setDefaultTimeout(45000);
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
  if (offline) await p.route(/\/(sdk|realtime)\//, (r) => r.abort());
  await p.goto(url + query);
  if (!query.includes('trailer')) { await screen(p, 'title'); await p.waitForFunction(() => window.TM); }
  return p;
}
const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const wait = (p, fn, arg, timeout) => p.waitForFunction(fn, arg, { timeout });
const ev = (p, fn, arg) => p.evaluate(fn, arg);
const phase = (p, ph) => wait(p, (ph) => TM.phase === ph, ph);
async function begin(p, how = 'click') {
  await wait(p, () => TM.phase === 'card' || TM.phase === 'play');
  while ((await ev(p, () => TM.phase)) === 'card') await p[how]('#go-card');
  await phase(p, 'play');
}
async function jump(p, id, how = 'click') {
  await ev(p, (id) => { TM.enter(TM.BEATS.find((b) => b.id === id).idx); }, id);
  await wait(p, (id) => TM.sim.beat.id === id, id); await begin(p, how);
}
const toGoal = (p) => ev(p, () => { const g = TM.sim.target(); TM.sim.p.x = g.x; TM.sim.p.z = g.z; });
const pos = (p) => ev(p, () => { const o = TM.sim.p || TM.sim.v; return [o.x, o.z]; });
const moved = (p, [x, z], d = 1) => wait(p, ([x, z, d]) => { const o = TM.sim.p || TM.sim.v; return Math.hypot(o.x - x, o.z - z) > d; }, [x, z, d]);
const want = (k) => !only || only.split(',').includes(k);

// Mean and spread of brightness in a freshly drawn frame.
const brightness = (view) => {
  const R = view.R, gl = R.r.getContext(); view.fade = 0; view.render(1 / 30);
  const px = new Uint8Array(R.w * R.h * 4); gl.readPixels(0, 0, R.w, R.h, gl.RGBA, gl.UNSIGNED_BYTE, px);
  let sum = 0, sq = 0, n = 0;
  for (let i = 0; i < px.length; i += 28) { const l = (px[i] + px[i + 1] + px[i + 2]) / 3; sum += l; sq += l * l; n++; }
  return { err: gl.getError(), mean: sum / n, spread: Math.sqrt(Math.max(0, sq / n - (sum / n) ** 2)), lit: !!view.scene.environment };
};
const drawn = (r, what) => assert.ok(r.err === 0 && r.lit && r.mean > 8 && r.mean < 245 && r.spread > 6, `${what} ${JSON.stringify(r)}`);

// One scene of every kind, with speech, a warning, a hint and a toast showing at once.
const SCENES = ['1.wake', '1.breach', '2.survey', '6.memorial', '3.area', '7.sirius1', '4.burn', '6.mindy', '11.hex1', '13.morse1', '11.chat', '12.ascent', '16.purnell', '19.dock', '26.rescue'];
async function tour(p, label, scenes = SCENES) {
  const bad = [];
  const look = async (what) => { await p.waitForTimeout(450); for (const m of await ev(p, inspect)) bad.push(`${label} ${what}: ${m}`); };
  await ev(p, () => { TM.prefs.voice = 0; TM.prefs.instant = true; TM.view.render = () => {}; TM.launch('solo', 0); });
  for (const id of scenes) {
    await ev(p, (id) => { TM.enter(TM.BEATS.find((b) => b.id === id).idx); }, id);
    await wait(p, (id) => TM.sim.beat.id === id && (TM.phase === 'card' || TM.phase === 'play'), id);
    while ((await ev(p, () => TM.phase)) === 'card') { await look(id + ' card'); await ev(p, () => document.getElementById('go-card').click()); }
    await phase(p, 'play'); await p.waitForTimeout(100);
    await ev(p, () => {
      const s = TM.sim, b = s.beat;
      if (b.kind === 'scan') s.act('pick', s.item.x, s.item.y);
      if (b.kind === 'calc') s.act('go');
      if (['field', 'drive', 'proc'].includes(b.kind) || (b.kind === 'fly' && b.mode !== 'orbit')) {
        TM.hud.voiceSub('My old university says growing crops somewhere counts as colonizing it, technically.', 'Mark Watney', 60);
        TM.hud.warn('Gust incoming · brace!', 60); TM.hud.hint('Left stick to move · drag to look · press <b>Use</b> to interact', 60); TM.hud.toast('Perfect', 'Held firm');
      }
    });
    await look(id);
    if (await ev(p, () => { const s = TM.sim; if (s.beat.kind !== 'talk') return false; while (!s.asking && !s.over) s.act('next'); return s.asking; })) await look(id + ' choice');
    await ev(p, () => TM.complete(false)); await look(id + ' result');
  }
  return bad;
}

try {
  if (want('desk')) {
    const a = await open();
    assert.equal(await ev(a, () => !!TM.sound.ctx), false, 'no audio before a gesture');
    await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close');
    await a.click('#settings'); await a.fill('#o-shake', '0');
    await a.click('#k-wave'); await a.keyboard.press('KeyK'); assert.match(await a.textContent('#k-wave'), /K/);
    await a.keyboard.press('Escape'); await wait(a, () => !document.querySelector('dialog[open]'));

    await a.click('#solo'); await screen(a, 'play');
    await a.waitForSelector('#card.chapter h2:text("Still Alive")');
    await begin(a);
    assert.equal(await ev(a, () => TM.view.opts.shake), 0);
    await wait(a, () => TM.sound.ctx?.state === 'running' && TM.sound.cur?.s);
    // a key pressed at once after Begin belongs to the game and cannot press Begin again
    await ev(a, () => { TM.sim.lock = 0.5; }); await a.keyboard.press('Space'); await ev(a, () => document.getElementById('go-card').click());
    assert.equal(await a.locator('.inst').count(), 1);
    // timed pulses with the keyboard
    for (let i = 0; i < 4; i++) { await wait(a, () => TM.sim.lock <= 0); await ev(a, () => { TM.sim.needle = TM.sim.zone; TM.sim.period = 1e6; }); await a.keyboard.press('Space'); await wait(a, (i) => TM.sim.hits === i + 1, i); }
    await a.waitForSelector('#card .pts:text("+")'); await a.click('#go-card'); await begin(a);
    // assembly: one wrong pick, then the right order
    await a.click(`[data-pick="${await ev(a, () => TM.sim.opts.findIndex((o) => o.why))}"]`); await a.waitForSelector('.msg.bad');
    for (let i = 0; i < 5; i++) { await a.click(`[data-pick="${await ev(a, () => TM.sim.opts.findIndex((o) => o.label === TM.sim.item.pick))}"]`); await wait(a, (i) => TM.sim.i > i || TM.sim.done, i); }
    await a.click('#go-card'); await begin(a);
    // walking and looking
    let p0 = await pos(a); await a.keyboard.down('KeyW'); await moved(a, p0); await a.keyboard.up('KeyW');
    const yaw = await ev(a, () => TM.view.orbit.yaw);
    await a.mouse.move(600, 300); await a.mouse.down(); await a.mouse.move(700, 300, { steps: 5 }); await a.mouse.up();
    await wait(a, (y) => TM.view.orbit.yaw < y - 0.2, yaw);
    await toGoal(a); await wait(a, () => TM.sim.i === 1);
    await a.waitForSelector('#prompt:not([hidden])'); await a.keyboard.press('KeyE'); await wait(a, () => TM.sim.i === 2);
    await a.keyboard.press('KeyJ'); await a.waitForSelector('#dlg-log[open] .entry'); await a.click('#dlg-log [data-close]'); await screen(a, 'play');
    await a.keyboard.press('Escape'); await screen(a, 'paused');
    const t0 = await ev(a, () => TM.sim.t); await a.waitForTimeout(300); assert.equal(await ev(a, () => TM.sim.t), t0);
    await a.keyboard.press('Escape'); await screen(a, 'play');
    // failure and retry
    await ev(a, () => { TM.sim.o2 = 0.01; }); await a.waitForSelector('#card.fail'); await a.click('#go-card'); await phase(a, 'play');
    assert.equal(await ev(a, () => TM.run.fails), 1);
    // dialogue and the end of the chapter
    await jump(a, '1.log6');
    for (let i = 0; i < 40 && (await ev(a, () => TM.phase)) === 'play'; i++) {
      if (await a.locator('[data-opt]').count()) await a.click(`[data-opt="${await ev(a, () => TM.sim.opts.findIndex((o) => o.q === 2))}"]`); else await a.keyboard.press('Enter');
      await a.waitForTimeout(30);
    }
    await a.click('#go-card'); await a.waitForSelector('#card.chapter .lbl:text("Chapter 1 complete")');
    await a.click('#go-card'); await begin(a);
    // worksheet
    await a.click('#go'); await a.waitForSelector('.msg.bad');
    await a.fill('[data-var=crew] input', '1'); await a.fill('[data-var=portion] input', '70'); await a.click('[data-var=portion] button:last-child');
    await a.waitForSelector('#go.ready'); await a.click('#go'); await a.click('#go-card'); await begin(a);
    // driving
    await jump(a, '2.search'); p0 = await pos(a); await a.keyboard.down('KeyW'); await moved(a, p0, 8); await a.keyboard.up('KeyW');
    // image search and codes
    await jump(a, '6.mindy');
    const box = await a.locator('.scanwrap').boundingBox(), it = await ev(a, () => TM.sim.item);
    await a.mouse.click(box.x + it.x * box.width, box.y + it.y * box.height); await wait(a, () => TM.sim.i === 1);
    await jump(a, '11.hex1'); await a.keyboard.press(await ev(a, () => TM.sim.want)); await wait(a, () => TM.sim.k === 1);
    await jump(a, '13.morse1'); await a.click(`[data-key="${await ev(a, () => TM.sim.want)}"]`); await wait(a, () => TM.sim.k === 1);
    await a.click('#pause'); await a.click('#quit'); await screen(a, 'title');
    await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close');
    await a.reload(); await screen(a, 'title'); await wait(a, () => window.TM);
    assert.match(await a.textContent('#record'), /1\/26 chapters/); assert.match(await a.textContent('#play'), /Continue.*Chapter 13/);
    assert.match(await a.textContent('#play'), /solo/);
    await a.click('#play'); await begin(a); assert.equal(await ev(a, () => TM.sim.beat.id), '13.morse1');
    await a.click('#pause'); await a.click('#chapters2'); await a.click('[data-ch="19"]'); await begin(a);
    assert.equal(await ev(a, () => TM.sim.beat.ci), 18);
    await a.context().close();
    console.log('desktop: audio, settings, remap, pulses, assembly, walking, mouse look, log, pause, retry, dialogue, worksheet, driving, scan, codes, leaderboard, persistence, chapters OK');
  }

  if (want('voice')) {
    const v = await open(), packs = [];
    v.on('request', (q) => { if (q.url().includes('/assets/v/')) packs.push(q.url()); });
    const heard = (id) => wait(v, (id) => TM.vox.live && document.getElementById('hud').dataset.voice === id, id);
    const skipOn = (id) => ev(v, (id) => { if (TM.vox.q.id === id) TM.vox.t0 -= 100; }, id);
    const quiet = () => wait(v, () => !TM.vox.q.busy && !document.getElementById('hud').dataset.voice);
    await v.click('#solo');
    await heard('1/s'); await v.waitForSelector('#card .saying');
    assert.ok(await ev(v, () => TM.sound.talking), 'music ducks under speech');
    assert.ok(packs.every((u) => u.includes('/01.')), 'only the current chapter is loaded');
    await v.click('#replay'); await quiet(); await v.keyboard.press('KeyR'); await heard('1/s');
    await v.click('#go-card'); await heard('1.wake/b');
    // the briefing carries into play with a subtitle, then gives way to the first cue
    await v.click('#go-card'); await phase(v, 'play'); await v.waitForSelector('#sub.on.voiced');
    await skipOn('1.wake/b'); await heard('1.wake/c0'); await v.waitForSelector('#sub b:text("Mark Watney")');
    await ev(v, () => { TM.vox.t0 += 30; }); // hold the line open on slow machines
    await v.keyboard.press('Escape'); await screen(v, 'paused');
    const at = await ev(v, () => TM.vox.q.cur.t); await v.waitForTimeout(300);
    assert.equal(await ev(v, () => TM.vox.q.cur.t), at); assert.equal(await ev(v, () => TM.vox.src), null);
    // the log borrows the channel and gives it back
    await v.click('#log2'); await v.click('#logbody [data-v="1/s"]'); await heard('1/s'); await v.waitForSelector('#logbody .entry.saying');
    await v.click('#dlg-log [data-close]'); await v.click('#resume'); await heard('1.wake/c0');
    // outcome and notes
    await ev(v, () => TM.sim.win()); await heard('1.wake/e');
    await v.click('#go-card'); await heard('1.breach/b');
    await v.click(`[data-pick="${await ev(v, () => TM.sim.opts.findIndex((o) => o.why))}"]`);
    await wait(v, () => TM.vox.live && TM.vox.q.id.startsWith('1.breach/d'));
    await ev(v, () => TM.complete(true)); await heard('1.breach/n0'); await v.waitForSelector('#card .entry.saying');
    // dialogue advances by itself, stops for a choice, then speaks the choice and the reply
    await jump(v, '1.log6'); await heard('1.log6/b');
    await skipOn('1.log6/b');
    await heard('1.log6/i0'); await wait(v, () => TM.view.stage.cast.watney.voice);
    await v.keyboard.press('Enter'); await heard('1.log6/i1'); await v.keyboard.press('Enter'); await heard('1.log6/i2');
    await v.click(`[data-opt="${await ev(v, () => TM.sim.opts.findIndex((o) => o.q === 2))}"]`);
    await wait(v, () => TM.vox.live && TM.vox.q.id.startsWith('1.log6/o2.'));
    await v.keyboard.press('Enter'); await wait(v, () => TM.vox.live && TM.vox.q.id.startsWith('1.log6/r2.'));
    // a result that went by unheard is read on the outcome card
    await jump(v, '2.survey'); await toGoal(v); await v.keyboard.press('KeyE'); await wait(v, () => TM.sim.i === 1); await heard('2.survey/i0');
    await ev(v, () => { TM.vox.t0 += 30; }); await v.waitForTimeout(100); await ev(v, () => TM.sim.win());
    await heard('2.survey/i0'); await v.waitForSelector('#card .saying[data-v="2.survey/i0"]');
    // volume and switching voices off
    await v.keyboard.press('Escape'); await v.click('#settings2'); await v.fill('#o-voice', '0.5');
    assert.ok(Math.abs((await ev(v, () => TM.sound.vox.gain.value / TM.T.voiceGain)) - 0.5) < 0.01);
    await v.fill('#o-voice', '0'); await v.click('#dlg-settings [data-close]'); await v.click('#resume');
    await jump(v, '2.survey'); await toGoal(v); await v.keyboard.press('KeyE'); await wait(v, () => TM.sim.i === 1);
    await v.waitForSelector('#sub.on:not(.voiced)'); assert.equal(await ev(v, () => TM.vox.q.busy), false);
    await v.context().close();
    // a missing pack falls back to text
    const g = await open(desk, { offline: true, query: '?debug&q=min&beat=12.morning' });
    await g.route(/\/assets\/v\//, (q) => q.abort());
    await g.click('#solo'); await begin(g); await wait(g, () => TM.vox.failed > 0 && !TM.vox.q.busy);
    await g.keyboard.press('Enter'); await wait(g, () => document.getElementById('next')?.dataset.v === '12.morning/i0');
    await g.context().close();
    console.log('voice: chapter packs, cards, subtitles, cues, pause, log replay, notes, auto-advance, choices, volume, fallback OK');
  }

  if (want('resume')) {
    const r = await open(desk, { offline: true });
    const back = async () => { await r.reload(); await screen(r, 'title'); await wait(r, () => window.TM); await r.click('#play'); await phase(r, 'play'); };
    await r.click('#solo'); await begin(r);
    await r.evaluate(() => TM.sim.win()); await r.click('#go-card'); await begin(r);
    for (let i = 0; i < 2; i++) { await r.click(`[data-pick="${await ev(r, () => TM.sim.opts.findIndex((o) => o.label === TM.sim.item.pick))}"]`); await wait(r, (i) => TM.sim.i > i, i); }
    await r.waitForTimeout(100); await back();
    assert.deepEqual(await ev(r, () => [TM.sim.beat.id, TM.sim.i, document.querySelectorAll('.steps li').length]), ['1.breach', 2, 2]);
    await jump(r, '2.survey'); await toGoal(r); await r.keyboard.press('KeyE'); await wait(r, () => TM.sim.i === 1); await r.waitForTimeout(100); await back();
    assert.deepEqual(await ev(r, () => [TM.sim.beat.id, TM.sim.i]), ['2.survey', 1]);
    await jump(r, '11.chat'); await ev(r, () => { TM.sim.act('next'); }); await wait(r, () => TM.sim.asking); await r.waitForTimeout(100); await back();
    assert.ok(await r.locator('[data-opt]').count()); assert.ok(await r.locator('.chat .log p').count());
    // leaving on the last results card of a chapter keeps the chapter
    await jump(r, '1.log6'); await ev(r, () => TM.sim.win()); await r.waitForSelector('#go-card');
    await r.reload(); await screen(r, 'title'); await wait(r, () => window.TM);
    assert.match(await r.textContent('#record'), /1\/26 chapters/); assert.match(await r.textContent('#play'), /Chapter 2/);
    await r.context().close();
    console.log('resume: assembly, walking, dialogue and finished chapters survive a reload OK');
  }

  if (want('touch')) {
    const m = await open(phone, { offline: true, query: '?debug&q=min&beat=2.survey' });
    const cdp = await m.context().newCDPSession(m);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const mid = async (sel, id = 1) => { const b = await m.locator(sel).boundingBox(); assert.ok(b.width >= 44 && b.height >= 44, sel); return [b.x + b.width / 2, b.y + b.height / 2, id]; };
    await m.tap('#help'); await m.waitForSelector('#dlg-help[open]');
    await touch('touchStart', [195, 650]); for (let y = 640; y > 250; y -= 20) await touch('touchMove', [195, y]);
    await m.waitForTimeout(200); await touch('touchEnd'); // rest before lifting, so the list does not fling and swallow the next tap
    await wait(m, () => document.querySelector('#dlg-help .scroll').scrollTop > 50);
    await m.tap('#dlg-help [data-close]'); await wait(m, () => !document.getElementById('dlg-help').open, null, 5000);
    await m.tap('#play'); await screen(m, 'play'); await begin(m, 'tap');
    await wait(m, () => document.getElementById('net').textContent === 'Offline');
    const jumpB = await mid('[data-act=alt]', 1), p0 = await pos(m); let p1;
    await touch('touchStart', [90, 700]); await touch('touchMove', [90, 670]); await touch('touchMove', [90, 640]);
    await moved(m, p0, 1);
    await touch('touchStart', [90, 640], jumpB); await wait(m, () => !TM.sim.p.ground && TM.sim.p.speed > 1);
    await touch('touchEnd'); await wait(m, () => TM.input.stick.y === 0 && !TM.input.held.size && TM.sim.p.ground);
    await touch('touchStart', [90, 700]); await touch('touchMove', [120, 660]); await touch('touchCancel');
    await wait(m, () => TM.input.stick.x === 0 && !document.getElementById('stick').classList.contains('on'));
    const yaw = await ev(m, () => TM.view.orbit.yaw);
    await touch('touchStart', [250, 400]); for (let x = 260; x < 340; x += 15) await touch('touchMove', [x, 400]); await touch('touchEnd');
    await wait(m, (y) => Math.abs(TM.view.orbit.yaw - y) > 0.2, yaw);
    assert.equal(await ev(m, () => visualViewport.scale), 1);
    await toGoal(m); await m.waitForSelector('[data-act=act].ready'); await m.tap('[data-act=act]'); await wait(m, () => TM.sim.i === 1);
    await m.tap('#pause svg'); await screen(m, 'paused');
    await m.tap('#settings2'); await m.tap('#o-invert'); assert.equal(await ev(m, () => TM.prefs.invert), true);
    await m.tap('#dlg-settings [data-close]'); await m.tap('#resume'); await screen(m, 'play');
    // a worksheet by touch
    await jump(m, '3.source', 'tap'); assert.ok(await m.isHidden('#touch'));
    await m.tap('[data-var=ox] button:nth-child(3)'); await wait(m, () => TM.sim.v.ox === 2);
    // a tap anywhere on a slider's track moves it
    await m.locator('[data-var=sols] input').scrollIntoViewIfNeeded(); const track = await m.locator('[data-var=sols] input').boundingBox();
    await m.touchscreen.tap(track.x + track.width - 16, track.y + track.height / 2); await wait(m, () => TM.sim.v.sols > 15);
    // two quick taps on an image both count
    await jump(m, '6.mindy', 'tap');
    for (let i = 0; i < 2; i++) { const b = await m.locator('.scanwrap').boundingBox(), it = await ev(m, () => TM.sim.item); await m.touchscreen.tap(b.x + it.x * b.width, b.y + it.y * b.height); await wait(m, (i) => TM.sim.i > i, i); }
    // tapping the view moves dialogue on
    await jump(m, '12.morning', 'tap'); const was = await ev(m, () => document.getElementById('next').dataset.v);
    await m.touchscreen.tap(195, 400); await wait(m, (v) => document.getElementById('next')?.dataset.v !== v, was);
    await jump(m, '2.search', 'tap'); p1 = await pos(m);
    await touch('touchStart', [90, 700]); await touch('touchMove', [120, 700]); await touch('touchMove', [150, 700]); await moved(m, p1, 3); await touch('touchEnd');
    await jump(m, '12.tilt', 'tap');
    const hold = await mid('[data-hold=act]'); await touch('touchStart', hold); await wait(m, () => TM.sim.on); await touch('touchEnd'); await wait(m, () => !TM.sim.on);
    await jump(m, '26.rescue', 'tap');
    await m.setViewportSize({ width: 844, height: 390 }); await wait(m, () => TM.view.cam.aspect > 2);
    for (const id of ['[data-act=act]', '[data-act=alt]', '[data-act=run]', '[data-act=down2]', '#pause']) {
      const [x, y] = await mid(id);
      assert.ok(await ev(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`);
    }
    await m.tap('#pause'); await m.tap('#quit'); await screen(m, 'title');
    await m.context().close();
    console.log('touch: scrolling, move+jump, cancel, look, interact, settings, worksheet, slider, scan, dialogue, driving, hold, landscape, offline OK');
  }

  if (want('layout')) {
    const sizes = (process.env.SIZES || '1280x720,390x664t,844x390t,360x640t,667x375t,820x1180t,1180x820t').split(',');
    const bad = [];
    for (const s of sizes) {
      const [width, height] = s.replace('t', '').split('x').map(Number), t = s.endsWith('t');
      const p = await open({ viewport: { width, height }, hasTouch: t, isMobile: t }, { offline: true });
      bad.push(...await tour(p, s)); await p.context().close();
    }
    assert.deepEqual(bad, []);
    console.log(`layout: edges only, nothing overlapping or out of reach at ${sizes.join(', ')} OK`);
  }

  if (only?.split(',').includes('webkit')) {
    const wk = await webkit.launch();
    try {
      const dev = { ...devices['iPhone 13'], deviceScaleFactor: 1 };
      const i = await open(dev, { offline: true, on: wk, query: '?debug&q=low&beat=2.survey' });
      assert.ok(await ev(i, () => document.body.classList.contains('touch')));
      await i.tap('#settings'); await i.tap('#o-invert'); assert.equal(await ev(i, () => TM.prefs.invert), true); await i.tap('#dlg-settings [data-close]');
      await i.tap('#solo'); await phase(i, 'card');
      await wait(i, () => TM.sound.ctx && (TM.vox.live || TM.sound.ctx.state !== 'running'));
      await begin(i, 'tap');
      const p0 = await pos(i); await i.touchscreen.tap(300, 350); await moved(i, p0, 1);
      await toGoal(i); await i.waitForSelector('[data-act=act].ready'); await i.tap('[data-act=act]'); await wait(i, () => TM.sim.i === 1);
      for (const id of ['1.comms', '6.memorial', '2.search', '19.dock', '26.crawl']) {
        await jump(i, id, 'tap'); await i.waitForTimeout(600);
        const r = await ev(i, `(${brightness})(TM.view)`); drawn(r, id);
        if (id === '26.crawl') assert.ok(r.mean > 25, 'the hull is lit in space');
      }
      await jump(i, '3.source', 'tap'); await i.tap('[data-var=ox] button:nth-child(3)'); await wait(i, () => TM.sim.v.ox === 2);
      await jump(i, '11.hex1', 'tap'); await i.tap(`[data-key="${await ev(i, () => TM.sim.want)}"]`); await wait(i, () => TM.sim.k === 1);
      await i.tap('#pause'); await screen(i, 'paused'); await i.tap('#resume'); await screen(i, 'play');
      await i.reload(); await screen(i, 'title'); await wait(i, () => window.TM);
      assert.match(await i.textContent('#play'), /Continue.*Chapter 11/);
      assert.deepEqual(await tour(i, 'iphone', ['1.wake', '2.survey', '6.memorial', '3.area', '4.burn', '6.mindy', '11.chat', '16.purnell']), []);
      await i.context().close();
      const t = await open({ ...devices['iPad (gen 7) landscape'], deviceScaleFactor: 1 }, { offline: true, on: wk });
      await t.tap('#chapters'); await t.tap('[data-ch="12"]'); await begin(t, 'tap');
      assert.equal(await ev(t, () => TM.sim.beat.ci), 11);
      assert.deepEqual(await tour(t, 'ipad', ['2.survey', '6.memorial', '3.area', '11.hex1', '26.rescue']), []);
      await t.context().close();
    } finally { await wk.close(); }
    console.log('webkit: iPhone and iPad rendering, audio, taps, sliders, codes, pause, resume and layout OK');
  }

  if (want('live')) {
    const small = { viewport: { width: 800, height: 450 } };
    const p1 = await open(small, { query: '?debug&q=min&beat=2.survey' }), p2 = await open(small, { query: '?debug&q=min&beat=2.ration' });
    await p1.click('#play'); await begin(p1); await wait(p1, () => TM.link.status === 'live');
    await p2.click('#play'); await begin(p2);
    for (const p of [p1, p2]) await p.waitForSelector('#net:text("Live · 2 crew")');
    await p2.click('#nettoggle'); await p2.click('[data-join]'); await wait(p2, () => TM.sim.beat.id === '2.survey'); await begin(p2);
    await wait(p1, () => [...TM.view.peers.values()][0]?.obj);
    const [x0, z0] = await ev(p1, () => { const o = [...TM.view.peers.values()][0].obj.position; return [o.x, o.z]; });
    await p2.keyboard.down('KeyW'); await wait(p1, ([x, z]) => { const o = [...TM.view.peers.values()][0].obj.position; return Math.hypot(o.x - x, o.z - z) > 2; }, [x0, z0]); await p2.keyboard.up('KeyW');
    await ev(p1, () => { TM.sim.o2 = 100; });
    await p2.keyboard.press('KeyG'); await p1.waitForSelector('.toast:has-text("Aid from")'); assert.ok((await ev(p1, () => TM.sim.o2)) > 120);
    await wait(p1, () => TM.link.world.m === 1);
    const before = await ev(p1, () => TM.run.score);
    await ev(p1, () => TM.sim.win()); await wait(p2, () => TM.link.world.m === 3);
    assert.equal((await ev(p1, () => TM.run.score)) - before, 175, 'co-op bonus');
    await p2.keyboard.press('Escape'); await screen(p2, 'paused'); await p1.waitForSelector('#net:text("Live · 1 crew")');
    await p2.click('#resume'); await p1.waitForSelector('#net:text("Live · 2 crew")');
    await p2.context().close(); await wait(p1, () => TM.link.peers.size === 0);
    await p1.context().close();
    console.log('live: roster, join, shared presence, movement, aid, support meter, co-op bonus, pause, rejoin OK');
  }

  if (want('text')) {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    const q = await open({ viewport: { width: 640, height: 360 } }, { query: '?debug', offline: true });
    await q.click('#settings'); await q.fill('#o-dof', '0.5'); assert.equal(await ev(q, () => TM.view.opts.dof), 0.5);
    await q.selectOption('#o-quality', 'low');
    await wait(q, () => TM.view.R.level === 'low' && !document.body.dataset.loading && TM.view.cine);
    await q.click('#dlg-settings [data-close]'); await q.click('#solo'); await begin(q); await q.waitForTimeout(800);
    // automatic quality that cannot keep up drops a level at the next scene
    await ev(q, () => { TM.prefs.quality = 'auto'; TM.gov.lower = true; });
    await jump(q, '1.breach'); assert.equal(await ev(q, () => document.getElementById('scene').dataset.quality), 'min');
    await q.context().close();
    console.log('text entry, live quality switching and automatic step down OK');
  }

  if (want('render')) {
    // Every shader family on the phone level and on a level with the full post chain.
    for (const level of (process.env.LEVELS || 'low,high').split(',')) {
      const f = await open({ viewport: { width: 320, height: 180 } }, { offline: true, query: `?trailer=1&q=${level}` });
      await wait(f, () => window.__TRAILER__, null, 120000);
      for (const beat of ['9.recover', '2.search', '10.homecoming', '8.meeting', '11.slow', '7.heat', '16.mutiny', '13.morse1', '15.liftoff', '26.crawl', '19.dock']) {
        await f.evaluate(async (beat) => { const A = window.__TRAILER__; await A.setup({ beat, warm: 0.2 }); A.step(1 / 30); }, beat);
        drawn(await f.evaluate(`(${brightness})(window.__TRAILER__.view)`), `${level} ${beat}`);
      }
      await f.context().close();
    }
    console.log('render: ground, rooms, hull and space draw on phone and desktop levels OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', (r) => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => {
      const A = window.__TRAILER__, s0 = await A.setup({ beat: '2.survey', seed: 4, skip: 1, hud: true });
      A.skip(2); A.step(1 / 60);
      return { dt: +(A.state().t - s0.t).toFixed(2), s: A.state(), cues: A.cues().map((c) => c.name) };
    });
    const one = await shoot(), two = await shoot();
    assert.ok(Math.abs(one.dt - 2) < 0.05); assert.deepEqual(one, two); assert.deepEqual(net, []);
    console.log('capture: deterministic and offline OK');
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
