// Real keyboard, mouse and multi-touch input, two live profiles, saving,
// offline play and deterministic capture.
// Needs an empty serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.STORMLIGHT_URL ?? 'http://localhost:8766/games/stormlight/';
const only = process.env.ONLY, shots = process.env.SHOTS;
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];
const desk = { viewport: { width: 1280, height: 720 } }, small = { viewport: { width: 800, height: 450 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };

const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const wait = (p, fn, arg, timeout) => p.waitForFunction(fn, arg, { timeout });
const ev = (p, fn, arg) => p.evaluate(fn, arg);
const shot = (p, n) => shots && p.screenshot({ path: `${shots}/${n}.png` });
async function open(opts = desk, { offline = false, query = '?q=min' } = {}) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage(); p.setDefaultTimeout(60000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query); if (!query.includes('trailer')) await screen(p, 'title');
  return p;
}
const want = k => !only || only.split(',').includes(k);
const go = async (p, id, beat = 0, arc = 'all') => { await ev(p, ([id, beat, arc]) => stormlight.startChapter(stormlight.C.at[id], arc, beat), [id, beat, arc]); if (!beat) { await screen(p, 'intro'); await p.click('#i-go'); } await screen(p, 'play'); };
// Stand beside the current objective.
const near = p => ev(p, () => { const m = stormlight.m, a = m.g.at || m.g.goal; m.w.p.x = a.x + 0.5; m.w.p.z = a.z + 2.6; });
const ui = (p, k) => wait(p, k => (document.getElementById('dlg').hidden ? '' : document.getElementById('dlg').dataset.kind) === k, k);
const finish = async p => { await ev(p, () => { const m = stormlight.m; while (m.phase !== 'done') m.skip(); }); await screen(p, 'results'); };
const fightReady = p => ev(p, () => { const m = stormlight.m; while (m.ui?.kind === 'lines') m.act('skip'); m.w.god = true; for (const f of m.w.foes) { f.hold = true; f.hp = f.maxHp = 1e5; } const f = m.w.foes[0]; m.w.p.x = f.x; m.w.p.z = f.z + 2; m.w.p.yaw = Math.PI; });
// Notes every event from here on, so that brief ones are not missed on a busy page.
const watch = p => ev(p, () => { const m = stormlight.m, e = m.emit.bind(m), d = m.drain.bind(m); window.saw = new Set(); m.emit = (t, o) => { window.saw.add(t); e(t, o); }; m.drain = () => { for (const x of m.w.events) window.saw.add(x.type); d(); }; });
const saw = (p, t) => wait(p, t => window.saw.has(t), t);
const pos = p => ev(p, () => [stormlight.m.w.p.x, stormlight.m.w.p.z]);
const moved = (p, [x, z]) => wait(p, ([x, z]) => Math.hypot(stormlight.m.w.p.x - x, stormlight.m.w.p.z - z) > 1, [x, z]);

try {
  if (want('desk')) {
    const a = await open();
    assert.equal(await ev(a, () => !!stormlight.audio.ctx), false, 'no audio before a gesture');
    await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close');
    await a.click('#m-settings'); await a.selectOption('#o-textSpeed', '3');
    await a.click('#tab-sound'); await a.uncheck('#o-autoVoice'); await a.uncheck('#o-voiceChoices');
    await a.click('#tab-video'); await a.fill('#o-shake', '0');
    await a.click('#tab-keys'); await a.click('[aria-label="Rebind Tonic"]'); await a.keyboard.press('KeyT'); assert.equal(await a.textContent('[aria-label="Rebind Tonic"]'), 'T');
    await a.keyboard.press('Escape'); await wait(a, () => document.getElementById('panel').hidden);
    assert.equal(await ev(a, () => stormlight.view.opts.shake), 0);

    // pick a path and walk in
    await a.click('#m-play'); await screen(a, 'select'); await a.click('#h-shallan'); assert.match(await a.textContent('#s-name'), /Shallan/);
    await a.click('#s-go'); await screen(a, 'intro'); assert.equal(await a.textContent('#i-title'), 'City of Bells');
    await a.click('#i-go'); await screen(a, 'play');
    await wait(a, () => stormlight.audio.ctx?.state === 'running' && stormlight.audio.cur);
    let at = await pos(a); await a.keyboard.down('KeyW'); await moved(a, at); await a.keyboard.up('KeyW');
    const yaw = await ev(a, () => stormlight.view.cam.yaw); await a.mouse.move(600, 300); await a.mouse.down(); await a.mouse.move(700, 300, { steps: 5 }); await a.mouse.up();
    await wait(a, y => Math.abs(stormlight.view.cam.yaw - y) > 0.1, yaw);
    await near(a); await a.waitForSelector('#h-prompt:not([hidden])'); await a.keyboard.press('KeyE'); await ui(a, 'lines');
    await a.keyboard.press('Space'); await wait(a, () => stormlight.m.ui.i === 1 || stormlight.m.ui.kind !== 'lines');
    await a.click(await a.isVisible('#d-skip') ? '#d-skip' : '#d-next');
    await ui(a, 'choice'); await a.click('#opt0');
    while (await ev(a, () => stormlight.m.ui?.kind === 'lines')) await a.keyboard.press('Enter');
    await wait(a, () => stormlight.m.i === 1 && !stormlight.switching);
    // sketching
    await near(a); await a.waitForTimeout(200); await a.keyboard.press('KeyE'); await wait(a, () => stormlight.m.ui);
    while (await ev(a, () => stormlight.m.ui?.kind === 'lines')) await a.keyboard.press('Enter');
    await ui(a, 'game'); for (let i = 0; i < 5; i++) await a.click('#tr' + i); await wait(a, () => stormlight.m.g.stepN === 1);
    // journal, sheet, pause
    await a.keyboard.press('KeyL'); await a.click('#tab-log'); assert.ok((await a.locator('.log p').count()) > 1); await a.keyboard.press('Escape'); await screen(a, 'play');
    await a.keyboard.press('Escape'); await screen(a, 'pause'); const t0 = await ev(a, () => stormlight.m.time); await a.waitForTimeout(300); assert.equal(await ev(a, () => stormlight.m.time), t0);
    await a.click('#p-quit'); await screen(a, 'title');
    await a.reload(); await screen(a, 'title'); assert.match(await a.textContent('#m-continue-sub'), /City of Bells/);
    await a.click('#m-continue'); await screen(a, 'play'); assert.equal(await ev(a, () => stormlight.m.i), 1, 'resumes mid-chapter');
    await finish(a); assert.match(await a.textContent('#r-body'), /Silver canopy bell/); await shot(a, 'results');
    await a.click('#r-next'); await screen(a, 'intro'); assert.match(await a.textContent('#i-num'), /Chapter 5/);
    await a.click('#i-back'); await screen(a, 'title'); assert.match(await a.textContent('#m-progress'), /^1 of/);
    await a.click('#m-codex'); await a.fill('#cx-find', 'bell'); await wait(a, () => document.querySelectorAll('#panel-body .entry').length > 0); await a.click('#panel-close');

    // jump ahead, fight with mouse and keys
    await a.click('#m-chapters'); await a.selectOption('#c-arc', 'kaladin'); await a.click('#b-wor'); await a.fill('#c-find', 'Patterns of Light'); await a.click('.ch'); await a.click('#c-go');
    await screen(a, 'intro'); await a.click('#i-go'); await screen(a, 'play'); assert.equal(await ev(a, () => stormlight.m.w.S.ideal), 3);
    await a.keyboard.press('Tab'); await a.click('#sp0'); await a.click('#tab-talents'); await a.click('#tal0'); await a.click('#tab-oaths'); assert.equal(await a.locator('.oaths .own').count(), 3); await shot(a, 'oaths'); await a.click('#panel-close'); await screen(a, 'play');
    await go(a, 'wor-086', 4, 'all'); await fightReady(a);
    await a.mouse.click(640, 300); await wait(a, () => stormlight.m.w.foes[0].hp < 1e5);
    await a.keyboard.press('Digit1'); await wait(a, () => stormlight.m.w.p.cds[0] > 0);
    await a.waitForTimeout(500); await a.keyboard.press('Space'); await wait(a, () => stormlight.m.w.p.dodgeCd > 0);
    await a.waitForTimeout(500); await a.keyboard.down('KeyQ'); await wait(a, () => stormlight.m.w.p.blocking); await a.keyboard.up('KeyQ');
    await ev(a, () => { stormlight.m.w.p.hp = 50; }); await a.keyboard.press('KeyT'); await wait(a, () => stormlight.m.w.p.tonics === 2);
    await ev(a, () => { const w = stormlight.m.w; w.kill(w.p); }); await screen(a, 'failed'); await a.click('#f-retry'); await screen(a, 'play');
    assert.equal(await ev(a, () => stormlight.m.w.p.hp === stormlight.m.w.p.maxHp), true);
    // an oath by holding
    await go(a, 'wok-067', 6); await ev(a, () => { while (stormlight.m.ui?.kind === 'lines') stormlight.m.act('skip'); }); await ui(a, 'hold');
    await a.keyboard.down('Space'); await wait(a, () => stormlight.m.w.S.ideal === 2); await a.keyboard.up('Space');

    // arena score reaches the board
    await a.keyboard.press('Escape'); await a.click('#p-quit'); await screen(a, 'title');
    await a.click('#labs-open'); await a.check('#labs-publish'); await a.click('#labs-close');
    await a.click('#m-arena'); await a.click('#h-dalinar'); await a.click('#s-go'); await screen(a, 'play');
    await wait(a, () => stormlight.hub.online && stormlight.m.w.foes.length > 0);
    await ev(a, () => stormlight.hub.op(3, stormlight.m.w.foes[0].rid, 300)); await wait(a, () => stormlight.m.score > 0);
    await a.keyboard.press('Escape'); await a.click('#p-quit'); await screen(a, 'title');
    await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close');
    await a.context().close();
    console.log('desktop: settings, remap, audio, movement, camera, dialogue, craft, resume, results, codex, jump, sheet, combat, oath, arena board OK');
  }

  if (want('road')) {
    const r = await open(small, { offline: true }); await ev(r, () => { stormlight.prefs.god = true; });
    const lure = () => ev(r, () => { const m = stormlight.m, f = m.g.guards[0], p = m.w.p; m.w.god = true; f.wait = 99; p.x = f.x; p.z = f.z + (f.z > 0 ? -9 : 9); f.yaw = f.z > 0 ? 0 : Math.PI; });
    // distract a watcher
    await go(r, 'wok-023', 2); await ev(r, () => { while (stormlight.m.ui?.kind === 'lines') stormlight.m.act('skip'); }); await lure();
    await r.waitForSelector('#h-prompt:text("Send Syl")'); await r.mouse.click(400, 200); await r.waitForTimeout(200);
    assert.equal(await ev(r, () => stormlight.m.g.lures || 0), 0, 'a stray click does not distract');
    await r.keyboard.press('KeyE'); await wait(r, () => stormlight.m.g.lures === 1);
    // escape with pursuers: dodge, no weapons
    await go(r, 'wor-i9', 5); await ev(r, () => { while (stormlight.m.ui?.kind === 'lines') stormlight.m.act('skip'); stormlight.m.w.god = true; });
    await wait(r, () => stormlight.m.g.hunters?.length && document.body.dataset.fight === '');
    await watch(r); const at = await pos(r); await r.keyboard.down('KeyW'); await moved(r, at); await r.keyboard.press('Space'); await saw(r, 'dodge'); await r.keyboard.up('KeyW');
    // a champion enrages, a counter lands
    await go(r, 'wok-prologue', 5); await fightReady(r); await watch(r);
    await ev(r, () => { const f = stormlight.m.g.boss; f.hold = false; f.hp = f.maxHp * 0.4; }); await wait(r, () => stormlight.m.g.boss.fury);
    await ev(r, () => { const w = stormlight.m.w, f = stormlight.m.g.boss; f.hold = true; f.inv = 0; w.state(f, 'idle'); w.zones = []; w.p.x = f.x; w.p.z = f.z + 2; w.p.yaw = Math.PI; w.p.riposte = 30; });
    await r.keyboard.press('KeyJ'); await saw(r, 'riposte');
    // each kind of journey draws
    for (const [id, beat] of [['ob-048', 0], ['wok-057', 5], ['ob-060', 0], ['wok-013', 2], ['wok-059', 5]]) {
      await go(r, id, beat); await ev(r, () => { while (stormlight.m.ui?.kind === 'lines') stormlight.m.act('skip'); stormlight.m.w.god = true; });
      await wait(r, () => stormlight.m.g.t > 0.5 && stormlight.view.bodies.size > 0); assert.equal(await ev(r, () => stormlight.errors || 0), 0, id);
    }
    // each kind of craft is acted out
    for (const [id, beat] of [['ob-120', 0], ['wor-081', 3], ['wok-053', 3], ['wok-027', 7], ['wor-i4', 2], ['row-067', 4], ['wor-011', 2], ['wok-i4', 1]]) {
      await go(r, id, beat); await ev(r, () => { const m = stormlight.m; if (m.phase === 'go') m.interact({ kind: 'goal' }); while (m.ui?.kind === 'lines') m.act('skip'); });
      await ui(r, 'game'); await ev(r, () => stormlight.m.act('auto'));
      if (id === 'ob-120') await wait(r, () => stormlight.view.woven?.length === 1);
      await wait(r, () => !stormlight.m.events.length); await r.waitForTimeout(150); assert.equal(await ev(r, () => stormlight.errors || 0), 0, id);
    }
    await r.context().close();
    console.log('road: distraction, escape, fury, counter, journeys, crafts OK');
  }

  if (want('voice')) {
    for (const q of ['?q=min', '?q=min&softvoice=1']) {
      const v = await open(small, { offline: true, query: q });
      await v.mouse.click(5, 5); await wait(v, () => stormlight.audio.ctx?.state === 'running');
      // Remember what is heard, since a short line can end before a busy page answers.
      await ev(v, () => {
        const V = stormlight.voice, run = V.run.bind(V), A = stormlight.audio, speak = A.speak.bind(A);
        window.heardLines = []; window.lines = []; V.run = h => { run(h); window.heardLines.push(h.text); window.lines.push(h); };
        A.speak = on => { if (on) window.ducked = true; speak(on); };
      });
      const heard = t => wait(v, t => window.heardLines.includes(t), t);
      // Holds the current line open, however slowly the page answers.
      const hold = () => ev(v, () => { const { m, hud, voice } = stormlight; m.ui.i = 0; hud.syncUi(); hud.speak(...m.ui.lines[0]); return new Promise(ok => { const f = () => { const h = voice.cur; if (h?.src) { h.src.playbackRate.value = 0.1; ok(); } else setTimeout(f, 20); }; f(); }); });
      await ev(v, () => stormlight.startChapter(stormlight.C.at['wok-011'], 'all', 0)); await screen(v, 'intro');
      await wait(v, () => window.heardLines.includes(stormlight.m.ch.epigraph));
      // the decoded clip is real sound of the promised length
      const [dur, want_, rms] = await ev(v, () => { const h = window.lines[0], d = h.buf.getChannelData(0); let s = 0; for (let i = 0; i < d.length; i += 7) s += d[i] * d[i]; return [h.dur, h.c.dur, Math.sqrt(s / (d.length / 7))]; });
      assert.ok(Math.abs(dur - want_) < 0.2 && rms > 0.01, `clip ${dur} ${want_} ${rms}`);
      if (q.includes('soft')) { await v.context().close(); continue; }
      await v.click('#i-go'); await screen(v, 'play'); await ui(v, 'lines');
      await wait(v, () => window.heardLines.includes(stormlight.m.ui.lines[0][1]));
      await v.click('#d-auto'); assert.equal(await ev(v, () => stormlight.prefs.autoVoice), false);
      await ev(v, () => { window.ducked = false; }); await hold();
      assert.ok(await ev(v, () => window.ducked), 'music dips under speech'); await wait(v, () => stormlight.audio.bedM.gain.value < 0.8);
      await shot(v, 'voice');
      // pausing holds the line, resuming carries on
      const n = await ev(v, () => stormlight.voice.played); await v.click('#d-again'); await wait(v, n => stormlight.voice.played > n, n);
      await hold();
      await v.keyboard.press('Escape'); await screen(v, 'pause'); assert.ok(await ev(v, () => !stormlight.voice.cur.src && stormlight.voice.cur.at >= 0));
      await v.click('#p-settings'); await v.click('#tab-sound'); await v.fill('#o-voice', '0.5'); assert.ok(Math.abs(await ev(v, () => stormlight.audio.vox.gain.value) - 0.75) < 0.01);
      const k = await ev(v, () => window.lines.length);
      await v.click('#panel-close'); await v.click('#p-resume'); await wait(v, k => window.lines.length > k, k);
      await v.click('#d-auto'); await wait(v, () => stormlight.m.ui.i >= 1, null, 30000); // continues by itself
      // a chosen answer is spoken by the hero, then answered
      await go(v, 'wok-011', 4); await ev(v, () => { const m = stormlight.m; stormlight.prefs.autoVoice = false; m.interact({ kind: 'goal' }); m.act('skip'); }); await ui(v, 'choice');
      const [said, reply] = await ev(v, () => { const o = stormlight.m.ui.options[0]; return [o.text, o.reply[0][1]]; }); await v.click('#opt0');
      await heard(said); await heard(reply);
      // subtitles off hides the words but keeps the voice
      await ev(v, () => { stormlight.prefs.subs = false; }); await hold(); await ev(v, () => stormlight.applyPrefs());
      assert.ok(await ev(v, () => document.getElementById('dlg').classList.contains('nosubs'))); await ev(v, () => { stormlight.prefs.autoVoice = true; });
      // lines not yet heard on the road carry on into the conversation at its end
      await go(v, 'wok-003', 2);
      const road = await ev(v, () => new Promise((done, fail) => {
        setTimeout(() => fail(new Error('narration was not carried over')), 50000);
        const s = stormlight, m = s.m, g = m.g, lines = m.beat.lines.map(l => l[1]);
        const tick = () => {
          const h = s.voice.cur;
          if (!window.roadVoice && s.hud.curSub?.vh && h?.src) { window.roadVoice = h; g.legN = g.route.length - 1; m.nextLeg(); m.w.p.x = g.goal.x; m.w.p.z = g.goal.z; }
          if (window.roadVoice && m.ui && s.hud.ui === m.ui) return done({ lines, lead: m.ui.lead, text: document.getElementById('d-text').textContent, same: s.voice.cur === window.roadVoice, next: m.ui.lines[1][1], said: window.roadVoice.text });
          requestAnimationFrame(tick);
        };
        tick();
      }));
      // a line all but finished is let go; any other carries on without restarting
      assert.ok(road.lead >= 1 && road.lead <= road.lines.length, `carried ${road.lead}`); assert.equal(road.text, road.lines[road.lines.length - road.lead]);
      if (road.text === road.said) assert.ok(road.same, 'the line carries on without restarting');
      await ui(v, 'lines'); await v.click('#d-next'); await wait(v, t => window.heardLines.includes(t), road.next);
      // and so does a line that falls due in the very moment the next conversation opens
      await go(v, 'wok-067', 5); await wait(v, () => stormlight.voice.pack && stormlight.voice.has('', stormlight.m.beat.after[0][1]));
      assert.ok(await ev(v, () => { const m = stormlight.m, line = m.beat.after[0][1]; while (m.ui?.kind === 'lines') m.act('skip'); m.finish(); return m.i === 6 && m.ui.lines.slice(0, m.ui.lead).some(l => l[1] === line); }));
      // lines spoken while walking
      await go(v, 'wok-011', 5); await heard(await ev(v, () => stormlight.m.beat.lines[0][1]));
      // a wordless pause does not hold up a spoken scene
      await ev(v, () => { stormlight.m.say([['', '…'], stormlight.m.beat.lines[0]], () => { stormlight.m.phase = 'play'; }); }); await wait(v, () => stormlight.m.ui?.i === 1, null, 20000);
      await ev(v, () => { const [w, t] = stormlight.m.beat.lines[0]; stormlight.voice.say(w, t); stormlight.prefs.voice = 0; stormlight.applyPrefs(); }); await wait(v, () => !stormlight.voice.cur);
      await v.context().close();
    }
    console.log('voice: epigraph, dialogue, carried-over narration, ducking, pause, volume, replay, auto advance, spoken choice, subtitles, fallback decoder OK');
  }

  if (want('touch')) {
    const m = await open(phone, { offline: true });
    await ev(m, () => Object.assign(stormlight.prefs, { autoVoice: false, voiceChoices: false }));
    const cdp = await m.context().newCDPSession(m);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const mid = async (sel, id = 1) => { const b = await m.locator(sel).boundingBox(); assert.ok(b && b.width >= 43 && b.height >= 43, sel); return [b.x + b.width / 2, b.y + b.height / 2, id]; };
    await shot(m, 'm-title');
    await m.tap('#m-chapters'); await screen(m, 'chapters'); await m.waitForTimeout(300);
    const [, ly] = await mid('#c-list'); await touch('touchStart', [195, ly + 80]); for (let y = ly + 70; y > ly - 100; y -= 15) await touch('touchMove', [195, y]); await touch('touchEnd');
    await wait(m, () => document.getElementById('c-list').scrollTop > 50);
    await m.tap('#c-find'); await m.keyboard.type('Stormblessed'); await wait(m, () => document.querySelectorAll('.ch').length < 10); await shot(m, 'm-chapters'); await m.tap('#c-back');
    await m.tap('#m-play'); await screen(m, 'select'); await m.tap('#h-shallan'); await m.waitForTimeout(800); await shot(m, 'm-select');
    await m.tap('#s-go'); await screen(m, 'intro'); await shot(m, 'm-intro'); await m.tap('#i-go'); await screen(m, 'play');
    assert.equal(await m.getAttribute('body', 'data-device'), 'touch');
    const at = await pos(m); await touch('touchStart', [80, 700]); await touch('touchMove', [80, 680]); await touch('touchMove', [80, 650]); await moved(m, at); await touch('touchEnd');
    await wait(m, () => stormlight.input.stick[1] === 0); await shot(m, 'm-play');
    const yaw = await ev(m, () => stormlight.view.cam.yaw); await touch('touchStart', [300, 400]); for (let x = 290; x > 200; x -= 15) await touch('touchMove', [x, 400]); await touch('touchEnd');
    await wait(m, y => Math.abs(stormlight.view.cam.yaw - y) > 0.1, yaw);
    await near(m); await m.waitForSelector('.tb-interact.on'); await m.tap('.tb-interact'); await ui(m, 'lines'); await m.waitForTimeout(1500); await shot(m, 'm-dlg');
    await m.tap('#d-next'); await m.tap('#d-next');
    // Skip is offered only while more than one line remains.
    for (let i = 0; i < 8 && await ev(m, () => stormlight.m.ui?.kind === 'lines'); i++) await m.tap(await m.isVisible('#d-skip') ? '#d-skip' : '#d-next');
    await ui(m, 'choice'); await shot(m, 'm-choice'); await m.tap('#opt1'); await wait(m, () => stormlight.m.stats.tones.length === 1);

    await ev(m, () => stormlight.startChapter(stormlight.C.at['wok-067'], 'all', 7)); await screen(m, 'play'); await fightReady(m);
    await m.waitForSelector('#touch[data-mode=fight]'); await m.waitForTimeout(500); await shot(m, 'm-fight');
    const blk = await mid('.tb-block', 1);
    await touch('touchStart', [80, 700]); await touch('touchMove', [120, 700]); await touch('touchStart', [120, 700], blk);
    await wait(m, () => stormlight.m.w.p.blocking && stormlight.input.stick[0] > 0.5); await touch('touchEnd');
    await wait(m, () => !stormlight.m.w.p.blocking && stormlight.input.stick[0] === 0);
    await touch('touchStart', [80, 700]); await touch('touchMove', [110, 680]); await touch('touchCancel'); await wait(m, () => stormlight.input.stick[0] === 0);
    await m.tap('.tb-dodge'); await wait(m, () => stormlight.m.w.p.dodgeCd > 0);
    await m.waitForTimeout(600); await m.tap('.tb-a2'); await wait(m, () => stormlight.m.w.p.cds[2] > 0);
    assert.equal(await ev(m, () => visualViewport.scale), 1);
    await m.setViewportSize({ width: 844, height: 390 }); await wait(m, () => stormlight.gfx.w === 844); await m.waitForTimeout(500); await shot(m, 'm-land');
    for (const id of ['.tb-light', '.tb-heavy', '.tb-dodge', '.tb-block', '.tb-a0', '.tb-a1', '.tb-a2', '.tb-tonic', '#h-pause']) { const [x, y] = await mid(id); assert.ok(await ev(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable`); }
    // distract by touch, then dodge while escaping
    await ev(m, () => { stormlight.prefs.god = true; });
    await ev(m, () => stormlight.startChapter(stormlight.C.at['wok-023'], 'all', 2)); await screen(m, 'play');
    await ev(m, () => { const g = stormlight.m; while (g.ui?.kind === 'lines') g.act('skip'); const f = g.g.guards[0]; f.wait = 99; g.w.p.x = f.x; g.w.p.z = f.z + (f.z > 0 ? -9 : 9); f.yaw = f.z > 0 ? 0 : Math.PI; });
    await m.waitForSelector('.tb-interact.on'); await m.tap('.tb-interact'); await wait(m, () => stormlight.m.g.lures === 1);
    await ev(m, () => stormlight.startChapter(stormlight.C.at['wok-001'], 'all', 3)); await screen(m, 'play'); await ev(m, () => { while (stormlight.m.ui?.kind === 'lines') stormlight.m.act('skip'); stormlight.m.w.god = true; });
    await m.waitForSelector('#touch[data-mode=evade]'); await watch(m); await m.tap('.tb-dodge'); await saw(m, 'dodge');
    await ev(m, () => { stormlight.prefs.god = false; });
    // hold an oath by touch
    await ev(m, () => stormlight.startChapter(stormlight.C.at['wok-067'], 'all', 6)); await screen(m, 'play'); await ev(m, () => { while (stormlight.m.ui?.kind === 'lines') stormlight.m.act('skip'); }); await ui(m, 'hold');
    await touch('touchStart', await mid('#hold')); await m.waitForTimeout(400); await shot(m, 'm-oath'); await wait(m, () => stormlight.m.w.S.ideal === 2); await touch('touchEnd');
    await m.tap('#h-pause'); await screen(m, 'pause'); await shot(m, 'm-pause'); await m.tap('#p-settings'); await m.tap('#o-hints'); assert.equal(await ev(m, () => stormlight.prefs.hints), false); await m.tap('#panel-close'); await m.tap('#p-resume');
    await finish(m); await m.waitForTimeout(1000); await shot(m, 'm-results'); await m.tap('#r-menu'); await screen(m, 'title'); await shot(m, 'm-title-land');
    await m.context().close();
    console.log('touch: scrolling, text entry, stick, look, interact, dialogue, simultaneous controls, cancel, landscape, hold, offline OK');
  }

  if (want('live')) {
    const p1 = await open(small), p2 = await open(small);
    await go(p1, 'wok-epilogue'); await wait(p1, () => stormlight.hub.online);
    await go(p2, 'wok-epilogue'); for (const p of [p1, p2]) { await p.waitForSelector('#h-netst:text("Live · 2")'); await wait(p, () => stormlight.view.peers.size === 1); }
    await ev(p2, () => { stormlight.m.w.p.x = 7; }); await wait(p1, () => Math.abs([...stormlight.view.peers.values()][0].pos.x - 7) < 0.5);
    await ev(p1, () => { stormlight.m.w.p.hp = 20; stormlight.m.w.calm = false; });
    await p2.keyboard.press('KeyG'); await wait(p1, () => stormlight.m.w.p.hp > 40 && stormlight.hub.w.unity > 0);
    // follow a friend into another chapter
    await go(p2, 'wok-i8'); await p1.waitForSelector('#h-peers button'); await p1.click('#h-peers button'); await screen(p1, 'intro'); await p1.click('#i-go'); await wait(p1, () => stormlight.m.ch.id === 'wok-i8' && stormlight.view.peers.size === 1);
    // co-op arena
    for (const p of [p1, p2]) { await ev(p, () => stormlight.startArena('kaladin')); await screen(p, 'play'); }
    for (const p of [p1, p2]) await wait(p, () => stormlight.hub.online && stormlight.m.w.foes.length > 0);
    assert.equal(await ev(p1, () => stormlight.m.run), await ev(p2, () => stormlight.m.run));
    const id = await ev(p1, () => { const f = stormlight.m.w.foes[0]; stormlight.m.w.hurt(f, 1e5, stormlight.m.w.p); return f.rid; });
    await wait(p2, id => !stormlight.m.map.has(id) && stormlight.hub.w.arena.score.length === 1, id); await wait(p1, () => stormlight.m.score > 0);
    await p2.context().close(); await wait(p1, () => stormlight.view.peers.size === 0);
    await p1.context().close();
    console.log('live: presence, movement, lending Light, following a friend, shared arena, leaving OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => { const A = window.__TRAILER__; await A.chapter('wok-067', 7, { seed: 4, hud: true }); A.skip(4); for (let i = 0; i < 60; i++) A.step(1 / 60, 1, i === 59); return { s: A.state(), cues: A.events().map(e => e.type) }; });
    const one = await shoot(), two = await shoot(); assert.deepEqual(one, two); assert.deepEqual(net, []);
    console.log('capture: deterministic and offline OK');
  }

  if (want('render')) {
    const f = await open({ viewport: { width: 320, height: 180 } }, { query: '?trailer=1&q=low' });
    await wait(f, () => window.__TRAILER__);
    for (const tier of ['low', 'medium', 'high']) {
      const r = await f.evaluate(async tier => {
        const A = window.__TRAILER__, g = A.gfx; g.setTier(tier); const out = [];
        for (const env of ['palace', 'plains']) {
          await A.scene(env, 'dusk', 1); A.extra('Kaladin', 0, 0); A.camera(() => ({ pos: [0, 1.6, 3], look: [0, 1.3, 0], fov: 45 })); A.step(0.1); A.step(0.1);
          const c = document.createElement('canvas'); c.width = 64; c.height = 36; const x = c.getContext('2d'); x.drawImage(g.canvas, 0, 0, 64, 36);
          const d = x.getImageData(0, 0, 64, 36).data; let s = 0, s2 = 0; for (let i = 0; i < d.length; i += 4) { s += d[i + 1]; s2 += d[i + 1] ** 2; }
          const n = d.length / 4; out.push({ mean: s / n, sd: Math.sqrt(s2 / n - (s / n) ** 2), post: Array.from(g.mFinal.uniforms.uPost.value.toArray()) });
        }
        A.view.opts.dof = 0; A.step(0.1); const off = g.dof.amount; A.view.opts.dof = 1;
        return { out, off, errors: g.shaderErrors, hdr: g.q.post };
      }, tier);
      assert.equal(r.errors, 0, `${tier} shaders`); assert.equal(r.off, 0);
      for (const o of r.out) {
        assert.ok(o.mean > 15 && o.mean < 240 && o.sd > 8, `${tier} draws a picture: ${JSON.stringify(o)}`);
        if (r.hdr) { assert.ok(o.post[3] > 0, 'depth of field'); if (tier !== 'low') assert.ok(o.post[0] > 0 && o.post[2] > 0, 'contact shadows and volumetric light'); if (tier === 'high') assert.ok(o.post[1] > 0, 'bounced light'); }
      }
    }
    await f.context().close();
    console.log('render: every tier draws, with its lighting and lens effects OK');
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
