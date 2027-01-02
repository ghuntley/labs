// Real keyboard, mouse and multi-touch input, phone and tablet layouts, WebKit, voices, resuming saved progress, two live profiles, leaderboard,
// offline play, deterministic capture and the rendering tiers.
// Needs an empty serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium, webkit, devices } = createRequire(import.meta.url)('playwright-core');
const url = process.env.EISENHORN_URL ?? 'http://localhost:8766/games/eisenhorn/';
const only = process.env.ONLY;
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.env.GL_ARGS?.split(' ') ?? [])] });
const errors = [];
const desk = { viewport: { width: 1280, height: 720 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };

async function open(opts = desk, { offline = false, query = '?debug&q=min' } = {}) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  p.setDefaultTimeout(45000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query);
  if (!query.includes('trailer')) await screen(p, 'title');
  return p;
}
const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const ui = (p, u) => p.waitForSelector(`#hud[data-ui=${u}]`, { state: 'attached' });
const wait = (p, fn, arg, timeout) => p.waitForFunction(fn, arg, { timeout });
const ev = (p, fn, arg) => p.evaluate(fn, arg);
const want = k => !only || only.split(',').includes(k);
const enter = async (p, how = 'click') => { await screen(p, 'card'); await p[how]('#cgo'); await screen(p, 'play'); await wait(p, () => EH.story.cur || EH.acting); };
const jump = async (p, ch, beat = 0, how = 'click') => { await ev(p, ([c, b]) => EH.play(EH.order.findIndex(o => o.id === c), b), [ch, beat]); await enter(p, how); };
// Pass over the opening lines and stand in the scene, unhurt.
const act = async p => {
  await wait(p, () => { if (EH.story.cur?.kind === 'talk') EH.story.cur.skip(); return !!EH.acting; });
  await ev(p, () => { EH.sim.god = true; });
  await wait(p, () => EH.sim.t > 0.1);
};
const near = (p, i = 0) => ev(p, i => { const s = EH.sim, c = s.clues.filter(c => !c.h)[i]; s.p.x = c.x + 0.8; s.p.z = c.z; s.p.vx = s.p.vz = 0; return c.i; }, i);
// One passive foe in front of the player on an empty field.
const dummy = (p, d = 2, hp = 500) => ev(p, ([d, hp]) => {
  const s = EH.sim; s.external = true; s.foes = []; s.allies = []; s.bolts = []; s.zones = []; s.tokens = { m: 0, r: 0 }; s.L.obs = []; s.bossPending = false;
  Object.assign(s.p, { x: 0, z: 0, yaw: Math.PI, vx: 0, vz: 0 });
  const f = s.spawn('thug', 0, -d, { puppet: () => {}, hp, max: hp }); window.dummy = f; return f.id;
}, [d, hp]);
const finish = p => ev(p, () => { EH.sim.win(); EH.story.auto = true; });

try {
  if (want('desk')) {
    const a = await open();
    assert.equal(await ev(a, () => !!EH.sound.ctx), false, 'no audio before a gesture');
    await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close');
    await a.click('#settings');
    await a.fill('#o-shake', '0');
    await a.click('#k-will'); await a.keyboard.press('KeyG');
    assert.match(await a.textContent('#k-will'), /G/);
    await a.click('#o-online');
    await a.keyboard.press('Escape'); await wait(a, () => !document.querySelector('dialog[open]'));

    // chapter select
    await a.click('#chapters'); assert.equal(await a.locator('#tabs button').count(), 5);
    await a.click('#tabs button:nth-child(3)'); assert.match(await a.textContent('#blurb'), /Quixos/);
    await a.click('#tabs button:nth-child(1)'); await a.click('[data-ch=x01]');
    await enter(a);
    assert.equal(await a.textContent('#net'), 'Solo');
    assert.equal(await ev(a, () => EH.view.opts.shake), 0);
    await wait(a, () => EH.sound.ctx?.state === 'running' && EH.sound.cur);

    // voices
    await wait(a, () => document.body.dataset.voice === '0.pre0' && EH.voice.time() > 0.2);
    await a.click('#autovoice'); assert.equal(await ev(a, () => EH.prefs.autoVoice), false);
    await a.keyboard.press('KeyV'); await wait(a, () => EH.voice.cur?.key === '0.pre0');
    await a.keyboard.press('Escape'); await screen(a, 'paused');
    assert.ok(await ev(a, () => EH.voice.cur.paused));
    await a.click('#settings2'); await a.click('#o-subtitles'); await a.fill('#o-voice', '0.5');
    assert.equal(await ev(a, () => EH.sound.vol.voice), 0.5);
    await a.click('#dlg-settings [data-close]'); await a.click('#resume');
    assert.ok(await ev(a, () => document.getElementById('talk').classList.contains('nosubs') && !EH.voice.cur.paused));
    await a.click('#next'); await wait(a, () => document.body.dataset.voice === '0.pre1');
    await a.keyboard.press('Space'); await a.keyboard.press('Space');
    await wait(a, () => document.body.dataset.voice === '0.pre3');
    assert.equal(await a.textContent('#speaker'), 'Lores Vibben');
    await a.click('#autovoice');
    await wait(a, () => document.body.dataset.voice === '0.pre4'); // carries on by itself
    await a.click('#skip'); await wait(a, () => EH.cur.beat === 1 && EH.story.cur);

    // investigation
    await act(a);
    const z0 = await ev(a, () => EH.sim.p.z);
    await a.keyboard.down('KeyW'); await wait(a, z => EH.sim.p.z < z - 0.5, z0); await a.keyboard.up('KeyW');
    await a.keyboard.press('KeyG'); await wait(a, () => EH.sim.p.sight > 0);
    const c = await near(a);
    await a.waitForSelector('#prompt:not([hidden])'); await a.keyboard.press('KeyE');
    await wait(a, c => document.body.dataset.voice === `1.k${c}`, c);
    await a.click('#next'); await wait(a, () => EH.acting && !EH.acting.held);
    await ev(a, () => { for (const c of EH.sim.clues) c.got = true; EH.sim.finishSearch(); });
    await wait(a, () => { if (EH.story.cur?.kind === 'talk') EH.story.cur.skip(); return EH.story.cur?.kind === 'deduce'; });
    await wait(a, () => document.body.dataset.voice === '1.q0');
    const right = await ev(a, () => EH.cur.ch.beats[1].qs[0].a[0]);
    await a.locator('#panel .opt-b', { hasNotText: right }).first().click(); await a.waitForSelector('#panel .opt-b.wrong');
    await a.locator('#panel .opt-b', { hasText: right }).click();
    await wait(a, () => document.body.dataset.voice === '1.q0w');
    await a.click('#pgo'); await wait(a, () => EH.cur.beat === 2);

    // combat
    await act(a); await dummy(a);
    await a.keyboard.press('KeyJ'); await wait(a, () => dummy.hp < 500);
    await a.keyboard.press('Space'); await wait(a, () => EH.sim.p.dodgeCd > 0);
    await dummy(a, 8); await a.keyboard.press('KeyK'); await wait(a, () => EH.sim.p.ammo < EH.sim.S.mag);
    await dummy(a, 5); await a.keyboard.press('KeyG'); await wait(a, () => dummy.st === 'stun');
    await ev(a, () => { EH.sim.p.forbidCd = 0; }); await a.keyboard.press('KeyR'); await wait(a, () => EH.sim.radGain > 0);
    await dummy(a, 2.5, 5); await a.waitForTimeout(900);
    const at = await ev(a, () => EH.view.project(0, 1, -2.5));
    await a.mouse.move(at.x, at.y); await a.mouse.down(); await wait(a, () => dummy.st === 'dead'); await a.mouse.up();
    await dummy(a, 8); await a.mouse.click(at.x, at.y, { button: 'right' }); await wait(a, () => dummy.hp < 500);
    await a.keyboard.press('Escape'); await screen(a, 'paused');
    const frozen = await ev(a, () => EH.sim.t); await a.waitForTimeout(400); assert.equal(await ev(a, () => EH.sim.t), frozen);
    await a.keyboard.press('Escape'); await screen(a, 'play');
    // defeat and retry
    await ev(a, () => { const s = EH.sim; s.god = false; s.p.inv = 0; s.p.hp = 1; s.hurt(50, null, 'Test'); });
    await screen(a, 'summary'); assert.equal(await a.textContent('#stitle'), 'Test');
    await a.click('#sgo'); await screen(a, 'play'); await wait(a, () => EH.acting && EH.sim.p.hp === EH.sim.p.max);

    // choice, summary, doctrine, leaderboard
    await ev(a, () => { EH.cur.score += 500; EH.sim.win(); });
    await wait(a, () => { if (EH.story.cur?.kind === 'talk') EH.story.cur.skip(); if (EH.acting) EH.sim.win(); return EH.story.cur?.kind === 'choice'; });
    const r0 = await ev(a, () => EH.save.rad);
    await a.click('#panel .side-r'); await wait(a, () => /^4\.c1/.test(document.body.dataset.voice || ''));
    await a.click('#pgo'); assert.ok(await ev(a, () => EH.save.rad) > r0);
    await wait(a, () => { EH.story.cur?.skip?.(); return EH.screen === 'summary'; });
    await a.click('#sperks button'); await screen(a, 'card');
    assert.equal(await ev(a, () => EH.cur.meta.id), 'x02');
    await enter(a); await a.click('#pause'); await a.click('#quit'); await screen(a, 'title');
    await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close');
    await a.reload(); await screen(a, 'title');
    assert.match(await a.textContent('#record'), /1\/79 chapters/); assert.match(await a.textContent('#play'), /Continue/);
    await a.click('#codex'); await a.waitForSelector('#codexbody li'); await a.click('#dlg-codex [data-close]');

    // interrogation and a rite
    await jump(a, 'x05', 2);
    await wait(a, () => { if (EH.story.cur?.kind === 'talk') EH.story.cur.skip(); return EH.story.cur?.kind === 'probe'; });
    await a.click('#panel .opt-b'); await a.click('#pfocus');
    await wait(a, () => /^2\.l/.test(document.body.dataset.voice || ''));
    await a.click('#pgo');
    await jump(a, 'x10', 0);
    await wait(a, () => { if (EH.story.cur?.kind === 'talk') EH.story.cur.skip(); return EH.story.cur?.kind === 'rite'; });
    await wait(a, () => document.body.dataset.voice === '0.k0');
    await a.keyboard.down('KeyD'); await wait(a, () => EH.story.cur.R.x > 0.3); await a.keyboard.up('KeyD');
    await a.context().close();
    console.log('desktop: settings, remap, chapters, voices, investigation, deduction, combat, defeat, choice, doctrine, leaderboard, persistence, interrogation, rite OK');
  }

  if (want('save')) {
    const s = await open({ viewport: { width: 960, height: 540 } });
    await ev(s, () => { Object.assign(EH.prefs, { autoVoice: false, online: false, textSpeed: 3 }); });
    await s.click('#settings'); await s.click('#o-hints'); await s.click('#dlg-settings [data-close]');
    const at = () => ev(s, () => document.getElementById('hud').dataset.at);
    const leave = async () => { const was = await at(); await s.reload(); await screen(s, 'title'); assert.equal(await s.getAttribute('#play', 'data-at'), was); return was; };
    await s.click('#chapters'); await s.click('[data-ch=x01]'); await enter(s);
    assert.equal(await s.textContent('#cgo'), 'Begin');
    await s.click('#next'); await s.click('#next'); await wait(s, () => document.body.dataset.voice === '0.pre2');
    // the same line after a reload
    await leave(); assert.match(await s.textContent('#playsub'), /scene 1 of/);
    await s.click('#play'); await screen(s, 'card'); assert.equal(await s.textContent('#cgo'), 'Resume');
    await enter(s); await wait(s, () => document.body.dataset.voice === '0.pre2');
    assert.equal(await ev(s, () => EH.story.log.length), 3);
    // evidence survives leaving
    await wait(s, () => { EH.story.cur?.skip?.(); return EH.cur.beat === 1; }); await act(s);
    await near(s); await s.waitForSelector('#prompt:not([hidden])'); await s.keyboard.press('KeyE');
    await wait(s, () => EH.sim.found === 1); await ui(s, 'talk');
    const c = await ev(s, () => EH.sim.clues.find(c => c.got).i);
    await leave(); await s.click('#chapters'); assert.match(await s.textContent('[data-ch=x01]'), /Resume 2\/5/);
    await s.click('[data-ch=x01]'); await enter(s); await wait(s, () => EH.acting);
    assert.ok(await ev(s, c => EH.sim.clues[c].got && EH.sim.found === 1 && EH.sim.score > 0, c));
    await ev(s, () => { for (const c of EH.sim.clues) c.got = true; EH.sim.finishSearch(); });
    await ui(s, 'deduce');
    const score = await ev(s, () => EH.cur.score); assert.ok(score > 0);
    // save and quit, then back to the same deduction with the score kept
    await s.keyboard.press('Escape'); await s.click('#quit'); await screen(s, 'title');
    await s.click('#play'); await enter(s); await ui(s, 'deduce');
    assert.equal(await ev(s, () => EH.cur.score), score); assert.ok(await ev(s, () => EH.sim.done && EH.cur.full));
    // a judgement is kept the moment it is made, and restarting the scene undoes it
    await jump(s, 'x01', 4); await wait(s, () => { EH.story.cur?.skip?.(); return EH.story.cur?.kind === 'choice'; });
    const r0 = await ev(s, () => EH.save.rad);
    await s.click('#panel .side-r'); await s.waitForSelector('#pgo');
    await s.keyboard.press('Escape'); await s.click('#restart'); await ui(s, 'talk');
    assert.equal(await ev(s, () => EH.save.rad), r0);
    await wait(s, () => { EH.story.cur?.skip?.(); return EH.story.cur?.kind === 'choice'; });
    await s.click('#panel .side-r'); await s.waitForSelector('#pgo');
    await s.reload(); await screen(s, 'title'); await s.click('#play'); await enter(s);
    await wait(s, () => document.body.dataset.voice === '4.post0'); assert.ok(await ev(s, () => EH.save.rad) > r0);
    // an unchosen doctrine waits
    await s.click('#next'); await screen(s, 'summary'); await s.click('#squit'); await screen(s, 'title');
    await s.reload(); await screen(s, 'title'); await s.click('#play'); await screen(s, 'summary');
    await s.click('#sperks button'); await enter(s);
    assert.equal(await ev(s, () => EH.cur.meta.id), 'x02'); assert.equal(await ev(s, () => Object.keys(EH.save.perks).length), 1);
    // start the chapter over
    await s.keyboard.press('Escape'); await s.click('#skipbeat'); await wait(s, () => EH.cur?.beat === 1 && EH.story.cur);
    await s.keyboard.press('Escape'); await s.click('#quit'); await screen(s, 'title');
    await s.click('#play'); await screen(s, 'card'); await s.click('#cagain');
    await wait(s, () => EH.screen === 'card' && document.getElementById('cgo').textContent === 'Begin');
    await enter(s); assert.equal(await ev(s, () => EH.cur.beat), 0);
    await s.context().close();
    // still saved when the shared progress module is unreachable
    const o = await browser.newContext({ viewport: { width: 640, height: 360 } }), q = await o.newPage();
    q.setDefaultTimeout(45000); q.on('pageerror', e => errors.push(e.message));
    await q.route(/\/games\/progress\.js/, r => r.abort());
    await q.goto(url + '?debug&q=min'); await screen(q, 'title');
    await q.click('#play'); await enter(q); await ev(q, () => EH.story.cur.auto());
    const was = await ev(q, () => document.getElementById('hud').dataset.at);
    await q.reload(); await screen(q, 'title'); assert.equal(await q.getAttribute('#play', 'data-at'), was);
    await o.close();
    console.log('saves: line, evidence, step, score, judgement, restart, doctrine, chapter restart, fallback OK');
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
    await m.tap('#play'); await enter(m, 'tap');
    await wait(m, () => document.getElementById('net').textContent === 'Offline');
    await wait(m, () => document.body.dataset.voice === '0.pre0');
    await m.tap('#line'); await wait(m, () => document.body.dataset.voice === '0.pre1');
    await m.tap('#skip'); await act(m);
    await m.tap('[data-act=will]'); await wait(m, () => EH.sim.p.sight > 0);
    await near(m); await m.tap('#prompt'); await ui(m, 'talk'); await m.tap('#next');
    await wait(m, () => EH.acting && !EH.acting.held);

    await jump(m, 'x02', 1, 'tap'); await act(m); await dummy(m, 9, 5000);
    const fire = await mid('[data-act=shoot]', 1), strike = await mid('[data-act=strike]', 2);
    await touch('touchStart', [80, 650]); await touch('touchMove', [110, 650]); await touch('touchMove', [140, 650]);
    await touch('touchStart', [140, 650], fire);
    await wait(m, () => EH.sim.p.vx > 1 && EH.sim.p.ammo < EH.sim.S.mag);
    assert.equal(await m.getAttribute('[data-act=shoot]', 'aria-pressed'), 'true');
    await touch('touchMove', [60, 650], fire); await wait(m, () => EH.sim.p.vx < -1);
    await touch('touchEnd');
    await wait(m, () => EH.input.touch.x === 0 && !EH.input.touch.held.size);
    await touch('touchStart', strike); await wait(m, () => EH.sim.p.st === 'strike'); await touch('touchEnd');
    await m.tap('[data-act=dodge] span'); await wait(m, () => EH.sim.p.dodgeCd > 0);
    await touch('touchStart', [80, 650]); await touch('touchMove', [120, 610]); await touch('touchCancel');
    await wait(m, () => EH.input.touch.x === 0 && !document.getElementById('stick').classList.contains('on'));
    assert.equal(await ev(m, () => visualViewport.scale), 1);
    await m.tap('#pause svg'); await screen(m, 'paused');
    await m.tap('#settings2'); await m.tap('#o-numbers'); assert.equal(await ev(m, () => EH.prefs.numbers), false);
    await m.tap('#dlg-settings [data-close]'); await m.tap('#resume'); await screen(m, 'play');
    await m.setViewportSize({ width: 844, height: 390 }); await wait(m, () => EH.hud.w === 844);
    for (const id of ['strike', 'shoot', 'dodge', 'will', 'forbid'].map(a => `[data-act=${a}]`).concat('#pause')) {
      const [x, y] = await mid(id);
      assert.ok(await ev(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`);
    }
    await m.setViewportSize({ width: 390, height: 844 });
    // a rite by touch, then the last scene of a chapter
    await jump(m, 'x06', 0, 'tap');
    await wait(m, () => { if (EH.story.cur?.kind === 'talk') EH.story.cur.skip(); return EH.story.cur?.kind === 'rite'; });
    const [rx, ry] = await mid('#ritepad');
    await touch('touchStart', [rx + 80, ry]); await wait(m, () => EH.story.cur.R.x > 0.3); await touch('touchEnd');
    await jump(m, 'x27', 0, 'tap'); await act(m); await finish(m);
    await screen(m, 'summary'); assert.ok(await m.isHidden('#touch'));
    await m.tap('#squit'); await screen(m, 'title');
    await m.context().close();
    console.log('touch: scrolling, voices, examine, move+fire, strike, dodge, cancel, settings, landscape, rite, offline OK');
  }

  if (want('devices')) {
    // Phones, tablets and desktop: text keeps to the edges, controls are reachable and every kind of scene can be played.
    const strays = p => ev(p, () => {
      const W = innerWidth, H = innerHeight, out = [], box = id => { const e = document.getElementById(id); const r = e.getClientRects().length && e.style.visibility !== 'hidden' && e.getBoundingClientRect(); return r && r.width && r.height ? r : null; };
      for (const id of ['tl', 'tr', 'stance', 'toasts', 'boss', 'banner', 'callout', 'caption', 'hint', 'prompt', 'leave', 'vitals', 'talk']) {
        const r = box(id); if (!r) continue;
        if (r.left < -2 || r.right > W + 2 || r.top < -2 || r.bottom > H + 2) out.push(`${id} off screen`);
        if (r.left < W * 0.6 && r.right > W * 0.4 && r.top < H * 0.6 && r.bottom > H * 0.4) out.push(`${id} mid-screen`);
      }
      for (const id of ['panel', 'rite']) { const r = box(id); if (r && !((W - r.right < 40 && r.left > W * 0.45) || (H - r.bottom < 40 && r.top > H * 0.38))) out.push(`${id} not docked`); }
      const live = [...document.querySelectorAll('#hud button, #hud #ritepad')].filter(b => b.getClientRects().length && !b.closest('#panel'));
      for (const b of live) {
        const r = b.getBoundingClientRect();
        if (!b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))) out.push(`${b.id || b.dataset.act || b.textContent} covered`);
      }
      const s = box('stick');
      if (s) for (const b of document.querySelectorAll('#pad button')) { const r = b.getBoundingClientRect(); if (r.width && r.left < s.right - 8 && r.bottom > s.top + 8 && r.top < s.bottom - 8) out.push(`${b.dataset.act} overlaps the stick`); }
      return out;
    });
    const clear = async (p, what) => assert.deepEqual(await strays(p), [], what);
    const until = (p, k) => wait(p, k => { if (EH.story.cur?.kind === 'talk') EH.story.cur.skip(); return EH.story.cur?.kind === k; }, k);
    const tour = async (p, how, name) => {
      await ev(p, () => Object.assign(EH.prefs, { autoVoice: false, textSpeed: 3 }));
      for (const id of ['play', 'chapters', 'purge', 'settings']) { await p.locator('#' + id).scrollIntoViewIfNeeded(); const b = await p.locator('#' + id).boundingBox(); assert.ok(b.y >= 0 && b.y + b.height <= p.viewportSize().height + 1, `${name}: ${id}`); }
      const notices = () => ev(p, () => { for (let i = 0; i < 3; i++) EH.hud.toast('Codex · The Amalathians', 'We guard the stability of the Imperium until the plan is revealed. '.repeat(5)); });
      await p[how]('#play'); await enter(p, how); await notices(); await clear(p, `${name} dialogue`);
      await p[how]('#line'); await wait(p, () => EH.story.log.length === 2);
      await act(p); await ev(p, () => { EH.sim.p.sight = 5; EH.hud.hint('Guidance.'); EH.hud.toast('Codex', 'A note for the record.'); });
      await wait(p, () => !!EH.hud.focus); await clear(p, `${name} investigation`);
      await near(p); await p.waitForSelector('#prompt:not([hidden])'); await clear(p, `${name} prompt`);
      await p[how]('#prompt'); await ui(p, 'talk'); await clear(p, `${name} evidence`);
      await jump(p, 'x02', 5, how); await act(p);
      await ev(p, () => { if (!EH.sim.boss) EH.sim.spawnBoss(); }); await wait(p, () => !document.getElementById('boss').hidden);
      await ev(p, () => { EH.sim.p.peril = 30; EH.sim.damage(EH.sim.boss, 30, 'shot'); });
      await notices(); await clear(p, `${name} combat`);
      await p[how]('#pause'); await screen(p, 'paused'); await p[how]('#resume'); await screen(p, 'play');
      await jump(p, 'x05', 1, how); await until(p, 'deduce'); await notices(); await clear(p, `${name} deduction`);
      await jump(p, 'x05', 2, how); await until(p, 'probe'); await clear(p, `${name} interrogation`);
      await p[how]('#panel .opt-b'); await p[how]('#pfocus'); await p[how]('#pgo');
      await jump(p, 'x01', 4, how); await until(p, 'choice'); await clear(p, `${name} choice`);
      await p[how]('#panel .opt-b'); await p[how]('#pgo');
      await jump(p, 'x10', 0, how); await until(p, 'rite'); await clear(p, `${name} rite`);
      await jump(p, 'x10', 3, how); await act(p); await clear(p, `${name} infiltration`);
      await jump(p, 'x16', 0, how); await act(p); await clear(p, `${name} flight`);
      // hero and Titan share the frame, and forward on the keys walks up the screen
      await jump(p, 'h06', 1, how); await act(p);
      await ev(p, () => { const s = EH.sim, f = s.boss || s.spawnBoss(); f.cd = 99; s.L.obs = []; s.p.x = 12; s.p.z = 4; EH.view.cam.snap = true; });
      await wait(p, () => { const s = EH.sim, v = EH.view, a = v.project(s.p.x, 1, s.p.z), b = v.project(s.boss.x, 20, s.boss.z); return !v.cam.snap && a.on && b.on && b.y < a.y; });
      await clear(p, `${name} Titan`);
      const from = await ev(p, () => ({ x0: EH.sim.p.x, z0: EH.sim.p.z, yaw: EH.view.cam.yaw }));
      await p.keyboard.down('KeyW'); await wait(p, f => Math.hypot(EH.sim.p.x - f.x0, EH.sim.p.z - f.z0) > 1, from); await p.keyboard.up('KeyW');
      const to = await ev(p, () => ({ x: EH.sim.p.x, z: EH.sim.p.z }));
      const along = ((from.x0 - to.x) * Math.sin(from.yaw) + (from.z0 - to.z) * Math.cos(from.yaw)) / Math.hypot(to.x - from.x0, to.z - from.z0);
      assert.ok(along > 0.95, `${name}: walking follows the camera (${along})`);
      await p.context().close();
    };
    const hand = async (name, width, height) => tour(await open({ viewport: { width, height }, hasTouch: true, isMobile: true }, { offline: true }), 'tap', name);
    await Promise.all([hand('phone', 360, 640), hand('phone sideways', 667, 375), hand('small phone sideways', 640, 360)]);
    await Promise.all([hand('tablet', 820, 1180), hand('tablet sideways', 1180, 820), open(desk, { offline: true }).then(p => tour(p, 'click', 'desktop'))]);
    console.log('devices: edge layout and every kind of scene on phones, tablets and desktop OK');
  }

  if (want('webkit')) {
    // iPhone and iPad in WebKit, when Playwright's WebKit is installed.
    let wk = null;
    try { wk = await webkit.launch(); } catch (e) { console.log('webkit: skipped, not installed'); }
    if (wk) try {
      for (const dev of ['iPhone 13', 'iPad (gen 7) landscape']) {
        const ctx = await wk.newContext({ ...devices[dev], deviceScaleFactor: 1 }), p = await ctx.newPage();
        p.setDefaultTimeout(90000);
        p.on('pageerror', e => errors.push(`${dev}: ${e.message}`));
        p.on('console', m => { if (m.type() === 'error' && /THREE|WebGL|shader/i.test(m.text())) errors.push(`${dev}: ${m.text().slice(0, 300)}`); });
        await p.goto(url + '?debug&q=' + (dev.startsWith('iPhone') ? 'medium' : 'low')); await screen(p, 'title');
        assert.equal(await ev(p, () => EH.input.device), 'touch');
        await p.tap('#settings'); await p.tap('#o-hints'); await p.tap('#dlg-settings [data-close]');
        await p.tap('#play'); await enter(p, 'tap');
        await wait(p, () => EH.sound.ctx?.state === 'running' && EH.voice.time() > 0.2);
        await p.tap('#line'); await wait(p, () => document.body.dataset.voice === '0.pre1');
        await p.tap('#skip'); await act(p);
        // WebKit has no multi-touch driver here, so the stick and buttons get pointer events directly
        const ptr = (sel, type, x, y, id) => ev(p, ([sel, type, x, y, id]) => document.querySelector(sel).dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: id === 1, clientX: x, clientY: y, bubbles: true, cancelable: true })), [sel, type, x, y, id]);
        await p.tap('[data-act=will]'); await wait(p, () => EH.sim.p.sight > 0);
        await near(p); await p.tap('#prompt'); await ui(p, 'talk'); await p.tap('#next'); await wait(p, () => EH.acting && !EH.acting.held);
        await jump(p, 'x02', 1, 'tap'); await act(p); await dummy(p, 9, 5000);
        const { height } = p.viewportSize(), y = height - 100, f = await p.locator('[data-act=shoot]').boundingBox();
        await ptr('#stickzone', 'pointerdown', 80, y, 1); await ptr('#stickzone', 'pointermove', 140, y, 1);
        await ptr('[data-act=shoot]', 'pointerdown', f.x + 20, f.y + 20, 2);
        await wait(p, () => EH.sim.p.vx > 1 && EH.sim.p.ammo < EH.sim.S.mag);
        await ptr('[data-act=shoot]', 'pointerup', f.x + 20, f.y + 20, 2); await ptr('#stickzone', 'pointerup', 140, y, 1);
        await wait(p, () => EH.input.touch.x === 0 && !EH.input.touch.held.size);
        await p.tap('[data-act=dodge]'); await wait(p, () => EH.sim.p.dodgeCd > 0);
        await jump(p, 'x05', 2, 'tap');
        await wait(p, () => { if (EH.story.cur?.kind === 'talk') EH.story.cur.skip(); return EH.story.cur?.kind === 'probe'; });
        await p.tap('#panel .opt-b'); await p.tap('#pfocus'); await p.tap('#pgo');
        await p.tap('#pause'); await screen(p, 'paused'); await p.tap('#quit'); await screen(p, 'title');
        await p.reload(); await screen(p, 'title'); assert.match(await p.textContent('#play'), /Continue/);
        await ctx.close();
      }
      console.log('webkit: iPhone and iPad menus, voices, investigation, combat, interrogation and saves OK');
    } finally { await wk.close(); }
  }

  if (want('live')) {
    const small = { viewport: { width: 800, height: 450 } };
    const p1 = await open(small), p2 = await open(small);
    await jump(p1, 'x01', 1); await act(p1); await wait(p1, () => EH.link.status === 'live');
    await jump(p2, 'x02', 1); await act(p2);
    for (const p of [p1, p2]) await p.waitForSelector('#net:text("Live · 2 inquisitors")');
    // reinforce from the pause menu
    await p2.click('#pause'); await p2.click('#joinlist button'); await enter(p2); await act(p2);
    for (const p of [p1, p2]) await wait(p, () => EH.view.peers.size === 1);
    await ev(p2, () => { EH.sim.p.x += 3; }); const x = await ev(p2, () => EH.sim.p.x);
    await wait(p1, x => Math.abs([...EH.view.peers.values()][0].tx - x) < 0.3, x);
    const c = await near(p1); await p1.waitForSelector('#prompt:not([hidden])'); await p1.keyboard.press('KeyE');
    await wait(p2, c => EH.sim.clues[c].got, c);
    await wait(p1, () => EH.link.shared.res > 0);
    // shared blows
    await jump(p1, 'x02', 1); await act(p1); await jump(p2, 'x02', 1); await act(p2);
    for (const p of [p1, p2]) await wait(p, () => EH.sim.coop && EH.sim.foes.length > 0);
    const id = await ev(p1, () => { const f = EH.sim.foes[0]; EH.sim.damage(f, f.max * 0.3, 'shot'); return f.id; });
    await wait(p2, id => { const f = EH.sim.foes.find(f => f.id === id); return f && f.hp < f.max; }, id);
    // the shared Purge
    for (const p of [p1, p2]) await ev(p, () => EH.purge());
    for (const p of [p1, p2]) { await wait(p, () => EH.sim?.external && EH.acting); await ev(p, () => { EH.sim.god = true; }); }
    for (const p of [p1, p2]) await wait(p, () => EH.sim.net && EH.sim.slots.length > 0);
    assert.equal(await ev(p1, () => EH.sim.pseed), await ev(p2, () => EH.sim.pseed));
    await ev(p1, () => { const f = EH.sim.slots[0]; EH.sim.damage(f, 20, 'will'); });
    await wait(p2, () => EH.sim.slots[0].hp < EH.sim.slots[0].max);
    await ev(p2, () => { for (const f of EH.sim.slots) EH.sim.damage(f, 300, 'will'); });
    for (const p of [p1, p2]) await wait(p, () => EH.sim.pwave === 2);
    await p2.keyboard.press('Escape'); await screen(p2, 'paused');
    assert.match(await p2.textContent('#pausenote'), /carries on without you/);
    await p2.click('#resume'); await p1.waitForSelector('#net:text("Live · 2 inquisitors")');
    await p2.context().close();
    await wait(p1, () => EH.link.peers.size === 0 && EH.view.peers.size === 0);
    await p1.context().close();
    console.log('conclave: presence, reinforce, movement, shared evidence, resolve, shared blows, shared Purge, pause, rejoin OK');
  }

  if (want('text')) {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    const q = await open({ viewport: { width: 640, height: 360 } }, { query: '?debug', offline: true });
    await q.click('#settings'); await q.selectOption('#o-quality', 'low');
    await wait(q, () => EH.view.R.level === 'low'); await q.selectOption('#o-quality', 'medium');
    await wait(q, () => EH.view.R.level === 'medium'); await q.selectOption('#o-quality', 'min'); await q.click('#dlg-settings [data-close]');
    await q.click('#purge'); await screen(q, 'play'); await wait(q, () => EH.sim.pwave === 1);
    await q.context().close();
    console.log('text entry, live quality switching and offline Purge OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => {
      const A = window.__TRAILER__; await A.setup({ ch: 'x08', beat: 0, skip: 2, hud: true });
      A.skip(3); A.step(1 / 60);
      return { s: A.state(), cues: A.cues().map(c => c.name) };
    });
    const one = await shoot(), two = await shoot();
    assert.ok(one.s.t > 4 && one.cues.length > 0); assert.deepEqual(one, two); assert.deepEqual(net, []);
    assert.ok(await ev(f, async () => (await __TRAILER__.voice('x01', '0.pre0'))[2] > 1));
    console.log('capture: deterministic and offline OK');
  }
  if (want('render')) {
    // The full lighting and relief chain on the tiers phones and desktops use.
    for (const [q, want] of [['low', 'pom ao vol bloom dof'], ['high', 'pom ao gi vol bloom dof']]) {
      const f = await open({ viewport: { width: 480, height: 270 } }, { query: `?trailer=1&q=${q}` });
      await wait(f, () => window.__TRAILER__);
      assert.equal(await f.getAttribute('#scene', 'data-effects'), want);
      for (const [ch, beat] of [['m05', 0], ['x08', 0], ['h07', 3], ['x14', 3], ['x06', 2]]) {
        const r = await f.evaluate(async ([ch, beat]) => {
          const A = window.__TRAILER__, R = A.view.R; await A.setup({ ch, beat, skip: 0.5, warm: 0.2 });
          A.step(); A.step();
          const keys = new Set(); let lit = true;
          R.scene.traverse(o => { if (o.isMesh && o.material.isMaterial && !o.material.isShaderMaterial) { lit &&= !!o.material.isMeshStandardMaterial; keys.add(o.material.customProgramCacheKey()); } });
          const c = document.createElement('canvas'); c.width = 32; c.height = 18; const g = c.getContext('2d'); g.drawImage(R.canvas, 0, 0, 32, 18);
          const d = g.getImageData(0, 0, 32, 18).data; let sum = 0; for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2];
          return { keys: [...keys], lit, env: !!R.scene.environment, dof: R.post.grade.uDof.value.y, light: sum / (32 * 18 * 3) };
        }, [ch, beat]);
        assert.ok(r.lit && r.env && r.dof > 0 && r.light > 8, `${q} ${ch}: ${JSON.stringify(r)}`);
        if (ch !== 'x06') { assert.ok(r.keys.includes('decal'), `${ch} has decals`); assert.ok(r.keys.some(k => k.startsWith('surfP')), `${ch} has relief`); }
      }
      await f.evaluate(() => { const V = window.__TRAILER__.view; V.ease(); window.__TRAILER__.step(); });
      assert.equal(await f.getAttribute('#scene', 'data-effects'), 'bloom');
      assert.equal(await f.getAttribute('#scene', 'data-shader-errors'), null);
      await f.context().close();
    }
    console.log('render: relief, decals, image-based light and post effects on low and high tiers OK');
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
