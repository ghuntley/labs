// Real keyboard, mouse and multi-touch input, saved progress, two live profiles,
// leaderboard, offline play, deterministic capture and the fuller renderer.
// Needs an empty serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.NEUROMANCER_URL ?? 'http://localhost:8766/games/neuromancer/';
const only = process.env.ONLY;
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.env.GL_ARGS?.split(' ') ?? [])] });
const errors = [];
const desk = { viewport: { width: 1280, height: 720 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 };

// Most flows step through dialogue by hand with voices off; the voice flow covers the defaults.
async function open(opts = desk, { offline = false, query = '?debug&q=min&voice=0', manual = true } = {}) {
  const ctx = await browser.newContext(opts), p = await ctx.newPage();
  if (manual) await ctx.addInitScript(() => { if (!localStorage.getItem('neuromancer.prefs-v1')) localStorage.setItem('neuromancer.prefs-v1', JSON.stringify({ autoText: false })); });
  p.setDefaultTimeout(60000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/Failed to load resource|WebSocket|GPU stall|GL Driver|Automatic fallback|AudioContext/.test(m.text())) errors.push(m.text()); });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query);
  if (!query.includes('trailer')) { await screen(p, 'title'); await wait(p, () => window.NM); }
  return p;
}
const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const wait = (p, fn, arg, timeout) => p.waitForFunction(fn, arg, { timeout });
const ev = (p, fn, arg) => p.evaluate(fn, arg);
const mode = (p, m) => wait(p, m => !NM.busy && NM.game?.mode === m && document.getElementById('hud').dataset.mode === m, m);
const goto = async (p, id) => { const [c, s] = id.split('.').map(Number); await ev(p, ([c, s]) => { NM.startGame(c - 1, s - 1); }, [c, s]); await wait(p, id => !NM.busy && NM.game?.sc.id === id && NM.game.mode !== 'next', id); };
// Run the script on to the next moment of a kind.
const seek = async (p, want) => {
  await ev(p, want => {
    const g = NM.game;
    for (let i = 0; i < 2000; i++) {
      const k = g.mode === 'play' ? g.goal.t : g.mode;
      if (k === want || g.mode === want) break;
      if (k === 'say' || k === 'wait') g.mode = 'next'; else if (k === 'choose') g.choose(0);
      else if (want === 'task' && k === 'task') g.startTask(g.goal);
      else if (['play', 'task', 'run'].includes(g.mode)) g.skipGoal();
      if (g.mode === 'next') g.next(); else break;
    }
  }, want);
  await wait(p, w => !NM.busy && (NM.game.mode === w || NM.game.goal?.t === w) && document.getElementById('hud').dataset.mode === NM.game.mode, want);
};
const near = p => ev(p, () => { const g = NM.game, t = g.targets()[0]; g.p.x = t.x; g.p.z = t.z + (t.actor ? 1 : 0); });
const finish = async p => { await ev(p, () => { const g = NM.game; g.si = g.ch.scenes.length - 1; g.course = null; g.foes = []; g.stack = []; g.mode = 'next'; }); await p.waitForSelector('#endc:not([hidden])'); };
const pos = p => ev(p, () => [NM.game.p.x, NM.game.p.z]);
const moved = (p, [x, z], d = 0.8) => wait(p, ([x, z, d]) => Math.hypot(NM.game.p.x - x, NM.game.p.z - z) > d, [x, z, d]);
const hold = async (p, k, fn, arg) => { await p.keyboard.down(k); await wait(p, fn, arg); await p.keyboard.up(k); };
const want = k => !only || only.split(',').includes(k);

try {
  if (want('desk')) {
    const a = await open();
    assert.equal(await ev(a, () => !!NM.sound.syn), false, 'no audio before a gesture');
    await a.click('#labs-open'); await a.waitForSelector('#labs-feed:text("Live")'); await a.check('#labs-publish'); await a.click('#labs-close');
    await a.click('#archive'); assert.match(await a.textContent('#arlist'), /Nothing filed/); await a.click('#dlg-ar [data-close]');
    await a.click('#settings');
    await a.fill('#o-shake', '0');
    await a.click('#k-signal'); await a.keyboard.press('KeyH'); assert.match(await a.textContent('#k-signal'), /H/);
    await a.selectOption('#o-quality', 'low'); assert.equal(await a.getAttribute('#scene', 'data-quality'), 'min'); // ?q= pins it
    await a.keyboard.press('Escape'); await wait(a, () => !document.querySelector('dialog[open]'));

    await a.click('#play'); await mode(a, 'say');
    assert.equal(await ev(a, () => NM.view.opt.shake), 0);
    await wait(a, () => NM.sound.syn?.c.state === 'running' && NM.sound.syn.moodName === 'chiba');
    await wait(a, () => document.querySelector('#line span')?.textContent.length > 0);
    // first press completes the line, the second moves on
    const first = await ev(a, () => NM.game.line.text);
    await wait(a, () => NM.game.lineT > 0.2);
    await a.keyboard.press('KeyE'); await wait(a, () => NM.hud.n === NM.game.line.text.length);
    await a.keyboard.press('KeyE'); await wait(a, f => NM.game.line?.text !== f, first);
    await a.waitForTimeout(250); await a.click('#talk'); await a.waitForTimeout(150);
    if (await ev(a, () => NM.game.mode === 'say')) await a.click('#next');
    await mode(a, 'play');
    assert.match(await a.textContent('#goal'), /Chatsubo/);

    let at = await pos(a); await a.keyboard.down('KeyW'); await moved(a, at); await a.keyboard.up('KeyW');
    await hold(a, 'ShiftLeft', () => NM.input.down('run'));
    const yaw = await ev(a, () => NM.view.yaw);
    await a.mouse.move(600, 300); await a.mouse.down(); await a.mouse.move(700, 300, { steps: 5 }); await a.mouse.up();
    await wait(a, y => NM.view.yaw < y - 0.2, yaw);
    await hold(a, 'KeyQ', y => NM.view.yaw > y, yaw - 0.3);
    // examine, then use the objective
    await ev(a, () => { const l = NM.game.looks[0]; NM.game.p.x = l.x; NM.game.p.z = l.z; });
    await a.waitForSelector('#prompt:has-text("Examine")'); await a.click('#prompt'); await wait(a, () => NM.game.stats.looks === 1);
    await near(a); await a.waitForSelector('#prompt:not([hidden])'); await a.keyboard.press('KeyE');
    await wait(a, () => NM.game.sc.id === '1.2' && !NM.busy); await mode(a, 'say');
    assert.equal(await ev(a, () => NM.save.sc), 1);
    await hold(a, 'Tab', () => NM.game.mode === 'play');
    await seek(a, 'choose'); await a.waitForTimeout(300); await a.click('#opts-c button:nth-child(2)');
    await wait(a, () => NM.game.flags.has('brash'));

    // a course
    await seek(a, 'run'); await wait(a, () => NM.view.cv);
    await hold(a, 'KeyD', () => NM.game.course.x > 2);
    await hold(a, 'KeyW', () => NM.game.course.y > 1);
    await hold(a, 'ShiftLeft', () => NM.game.course.boosting);
    await a.keyboard.press('Space'); await wait(a, () => NM.game.course.rollCool > 0);
    await ev(a, () => { NM.game.course.s = NM.game.course.len - 5; });
    await wait(a, () => !NM.game.course && !NM.view.cv && !NM.busy);

    // tasks
    await goto(a, '1.6'); await seek(a, 'task'); await hold(a, 'Space', () => NM.game.mode !== 'task');
    await goto(a, '18.1'); await seek(a, 'task');
    await ev(a, () => { const t = NM.game.task; t.t = 1; const s = t.step.bind(t); t.step = (dt, i) => { t.pos = t.goal; s(dt, i); }; });
    await a.click('#track'); await wait(a, () => NM.game.stats.perfect === 1);
    await goto(a, '6.1'); await seek(a, 'task'); await ev(a, () => { NM.game.task.show = 0; });
    const pat = await ev(a, () => NM.game.task.pattern);
    await a.keyboard.press(['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'][pat[0]]); await wait(a, () => NM.game.task.got === 1);
    for (const [i, k] of pat.slice(1).entries()) { await a.click(`#seq button:nth-child(${k + 1})`); await wait(a, i => !NM.game.task || NM.game.task.got > i + 1, i); }

    // a fight, failure and retry
    await goto(a, '4.6'); await seek(a, 'fight');
    await ev(a, () => { const g = NM.game; g.foes.forEach((f, i) => Object.assign(f, { x: g.p.x, z: g.p.z - 1.5 - i * 3, cool: 99 })); });
    await a.mouse.click(640, 300); await wait(a, () => NM.game.foes.some(f => f.hp < f.max));
    await a.mouse.click(640, 300, { button: 'right' }); await wait(a, () => NM.game.p.shotCool > 0);
    await a.keyboard.press('Space'); await wait(a, () => NM.game.p.dashCool > 0);
    await ev(a, () => { const g = NM.game; g.p.st = 'move'; g.p.dashAt = -9; g.p.safe = 0; g.p.hp = 5; g.hurtPlayer(50, null, 'Test over'); });
    await a.waitForSelector('#failed:not([hidden])'); assert.equal(await a.textContent('#why'), 'Test over');
    await a.click('#retry'); await mode(a, 'play'); assert.equal(await ev(a, () => NM.game.p.hp), 100);
    await a.keyboard.press('Escape'); await screen(a, 'paused');
    const frozen = await ev(a, () => NM.game.time); await a.waitForTimeout(300); assert.equal(await ev(a, () => NM.game.time), frozen);
    await a.click('#log'); assert.ok((await a.locator('#arlist p').count()) > 0); await a.click('#dlg-ar [data-close]');
    await a.click('#skipg2'); await screen(a, 'play'); await wait(a, () => NM.game.goal?.t !== 'fight');

    // stealth
    await goto(a, '16.2'); await seek(a, 'sneak'); await a.keyboard.press('KeyF'); await wait(a, () => NM.game.p.cloaked);

    // finishing a chapter, leaderboard, persistence
    await a.click('#pause'); await a.click('#quit'); await screen(a, 'title');
    await a.click('#chapters'); assert.equal(await a.locator('#chlist button').count(), 24);
    await a.click('#chlist [data-ch="12"]'); await wait(a, () => NM.game?.ci === 12 && !NM.busy);
    await finish(a); await a.click('#go'); await wait(a, () => NM.game.ci === 13 && !NM.busy && NM.view.cv); // chapter 14 opens on a flight
    await a.click('#pause'); await a.click('#quit'); await screen(a, 'title');
    await a.click('#labs-open'); await a.waitForSelector('#labs-rows li[data-mine=true]'); await a.click('#labs-close');
    await a.reload(); await screen(a, 'title');
    assert.equal(await a.textContent('#playt'), 'Continue'); assert.match(await a.textContent('#record'), /Chapter 14 · 1\/24/);
    await a.click('#archive'); assert.match(await a.textContent('#arlist'), /Michèle/); await a.keyboard.press('Escape');
    await goto(a, '24.3'); await finish(a); assert.equal(await a.textContent('#go'), 'Finish');
    await a.click('#go'); await screen(a, 'title');
    await a.context().close();
    console.log('desktop: audio, settings, remap, dialogue, movement, mouse, tasks, course, fight, stealth, pause, chapters, leaderboard, persistence OK');
  }

  if (want('resume')) {
    const r = await open(desk, { offline: true });
    const again = async () => { await r.reload(); await screen(r, 'title'); await wait(r, () => window.NM); assert.equal(await r.textContent('#playt'), 'Continue'); await r.click('#play'); await wait(r, () => !NM.busy && NM.game && NM.game.mode !== 'next'); };
    await r.click('#play'); await mode(r, 'say');
    await wait(r, () => NM.game.lineT > 0.2); await r.keyboard.press('KeyE'); await r.keyboard.press('KeyE');
    await wait(r, () => NM.game.line?.text.startsWith('Night City'));
    await again(); await mode(r, 'say');
    assert.match(await ev(r, () => NM.game.line.text), /^Night City/, 'resumes on the same line');
    assert.ok(await ev(r, () => NM.hud.log[0].text.startsWith('The sky')), 'the recap remembers earlier lines');
    await seek(r, 'play');
    await ev(r, () => { const l = NM.game.looks[0]; NM.game.p.x = l.x; NM.game.p.z = l.z; });
    await r.waitForSelector('#prompt:has-text("Examine")'); await r.keyboard.press('KeyE'); await wait(r, () => NM.game.stats.looks === 1);
    await near(r); await r.waitForSelector('#prompt:not([hidden])'); await r.keyboard.press('KeyE');
    await wait(r, () => NM.game.sc.id === '1.2' && !NM.busy); await mode(r, 'say');
    const score = await ev(r, () => NM.game.score); assert.ok(score > 0);
    await seek(r, 'choose'); await r.waitForTimeout(300); await r.click('#opts-c button:nth-child(2)'); await mode(r, 'say');
    const said = await ev(r, () => NM.game.line.text);
    await r.click('#pause'); await r.click('#quit'); await screen(r, 'title');
    assert.match(await r.textContent('#plays'), /Chatsubo/);
    await r.click('#archive'); assert.match(await r.textContent('#arlist'), /Beautiful Girl/); await r.click('#dlg-ar [data-close]');
    await again(); await mode(r, 'say');
    assert.equal(await ev(r, () => NM.game.line.text), said, 'resumes inside a chosen branch');
    assert.deepEqual(await ev(r, () => [NM.game.flags.has('brash'), NM.game.score]), [true, score]);
    // the shared save alone is enough on another device
    await ev(r, () => localStorage.removeItem('neuromancer.mark-v1'));
    await again(); await mode(r, 'say'); assert.equal(await ev(r, () => NM.game.line.text), said);
    await r.click('#pause'); await r.click('#restart'); await wait(r, () => !NM.busy && NM.game?.line?.who === 'patron');
    assert.equal(await ev(r, () => NM.game.score), score);
    await r.context().close();
    console.log('resume: same line after reload, chosen branch, score, archive, shared save, restart OK');
  }

  if (want('voice')) {
    const v = await open(desk, { offline: true, query: '?debug&q=min', manual: false });
    const packs = []; v.on('request', r => { const m = /assets\/voice\/(\d+)/.exec(r.url()); if (m) packs.push(m[1]); });
    const speaking = () => wait(v, () => NM.voice.speaking && NM.voice.pos > 0.3);
    await v.click('#play'); await mode(v, 'say'); await speaking();
    assert.deepEqual(packs, ['01'], 'only the chapter being played is fetched');
    assert.match(await v.textContent('#line'), /^The sky above the port/);
    assert.equal(await ev(v, () => NM.hud.n === NM.game.line.text.length && NM.voice.ducked), true, 'full subtitle and a ducked mix');
    // pausing holds the place
    await v.keyboard.press('Escape'); await screen(v, 'paused');
    const held = await ev(v, () => NM.voice.pos); await v.waitForTimeout(400);
    assert.equal(await ev(v, () => NM.voice.pos), held); assert.equal(await ev(v, () => NM.voice.speaking), false);
    await v.click('#resume'); await wait(v, h => NM.voice.speaking && NM.voice.pos > h, held);
    // moves on by itself when the line ends
    await wait(v, () => NM.game.line?.text.startsWith('Night City'));
    await speaking();
    // one press skips; Auto can be switched off in place
    await v.click('#autov'); assert.equal(await ev(v, () => NM.prefs.autoText), false);
    assert.match(await ev(v, () => NM.game.line.text), /^Night City/);
    const before = await ev(v, () => NM.voice.played);
    await v.click('#again'); await wait(v, b => NM.voice.played === b + 1, before);
    await v.keyboard.press('KeyF'); await wait(v, b => NM.voice.played === b + 2, before);
    assert.match(await ev(v, () => NM.game.line.text), /^Night City/, 'hearing a line again stays on it');
    // leaving and coming back shows the same line again
    await v.click('#pause'); await v.click('#quit'); await screen(v, 'title'); await v.click('#play'); await mode(v, 'say');
    assert.match(await v.textContent('#line'), /^Night City/, 'a resumed line keeps its words');
    await speaking();
    await v.keyboard.press('KeyE'); await mode(v, 'play'); await wait(v, () => !NM.voice.cur);
    // examining something reads it aloud
    await ev(v, () => { const l = NM.game.looks[0]; NM.game.p.x = l.x; NM.game.p.z = l.z; });
    await v.waitForSelector('#prompt:has-text("Examine")'); await v.keyboard.press('KeyE'); await speaking();
    assert.equal(await ev(v, () => NM.voice.cur.kind), 'look');
    // characters, choices, notes and flights
    await goto(v, '1.2'); await speaking(); assert.equal(await ev(v, () => NM.voice.cur.step.who), 'patron');
    await seek(v, 'choose'); await wait(v, () => NM.voice.cur?.kind === 'choice' && NM.voice.speaking);
    await v.click('#opts-c button:nth-child(2)'); await wait(v, () => NM.voice.cur?.step.who === 'case' && NM.voice.speaking);
    for (let i = 0; i < 40 && !await ev(v, () => !!NM.game.line?.note); i++) { await ev(v, () => { NM.game.mode = 'next'; NM.game.next(); }); }
    await wait(v, () => document.getElementById('talk').classList.contains('note') && NM.voice.speaking);
    assert.equal(await v.textContent('#who'), 'The Fall');
    await seek(v, 'run'); await wait(v, () => NM.voice.cur?.kind === 'run' && NM.voice.speaking);
    assert.match(await v.textContent('#sub'), /lattices/);
    await ev(v, () => { NM.game.course.held = Infinity; NM.game.course.s = NM.game.course.len - 5; });
    await wait(v, () => !NM.game.course && !NM.busy && NM.voice.cur?.step.text.startsWith('And every night'));

    // settings: volume, subtitles, archive playback
    await v.click('#pause'); await v.click('#settings2');
    await v.fill('#o-voice', '0.5'); await wait(v, () => Math.abs(NM.voice.out.gain.value - 0.5 * NM.T.voiceGain) < 0.02);
    await v.click('#o-subtitles'); await v.click('#dlg-settings [data-close]');
    await v.click('#archive2'); await v.click('#arlist .listen'); await wait(v, () => NM.voice.aside?.src);
    await v.click('#dlg-ar [data-close]'); await wait(v, () => !NM.voice.aside);
    await v.click('#resume'); await wait(v, () => document.getElementById('talk').classList.contains('mute'));
    await v.click('#pause'); await v.click('#settings2'); await v.fill('#o-voice', '0'); await v.click('#dlg-settings [data-close]'); await v.click('#resume');
    await wait(v, () => !NM.voice.cur && !document.getElementById('talk').classList.contains('mute'));
    assert.ok(await v.isVisible('#line'), 'text returns when voices are off');
    await v.context().close();

    // a missing pack falls back to text
    const ctxless = await open(desk, { offline: true, query: '?debug&q=min', manual: false });
    await ctxless.route(/assets\/voice\//, r => r.fulfill({ status: 404, body: '' }));
    await ctxless.click('#play'); await mode(ctxless, 'say');
    await wait(ctxless, () => NM.voice.state === 'failed' && !NM.game.line?.text.startsWith('The sky'));
    await ctxless.context().close();
    console.log('voice: per-chapter loading, auto advance, pause, skip, looks, choices, notes, flights, settings, archive, fallback OK');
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
    await wait(m, () => NM.game.lineT > 0.2);
    const [lx, ly] = await (async () => { const b = await m.locator('#line').boundingBox(); return [b.x + 40, b.y + 10]; })();
    await ev(m, () => { NM.prefs.textSpeed = 3; }); await wait(m, () => NM.hud.n === NM.game.line.text.length);
    await m.touchscreen.tap(lx, ly); await wait(m, () => !NM.game.line?.text.startsWith('The sky'));
    const sk = await mid('#skip'); await touch('touchStart', sk); await mode(m, 'play'); await touch('touchEnd');
    await m.waitForSelector('#touch:not([hidden])');

    // stick, run and look at once
    const at = await pos(m), run = await mid('#t-run', 1), yaw = await ev(m, () => NM.view.yaw);
    await touch('touchStart', [90, 700]); await touch('touchMove', [90, 670]); await touch('touchMove', [90, 640]);
    await touch('touchStart', [90, 640], run);
    await wait(m, () => NM.input.touch.y > 0.8 && NM.input.down('run') && NM.game.p.speed > 4.5);
    await touch('touchStart', [90, 640], run, [300, 400, 2]); await touch('touchMove', [90, 640], run, [260, 400, 2]); await touch('touchMove', [90, 640], run, [240, 400, 2]);
    await wait(m, y => NM.view.yaw > y + 0.1, yaw);
    await moved(m, at); await touch('touchEnd');
    await wait(m, () => NM.input.touch.y === 0 && !NM.input.touch.held.size);
    await touch('touchStart', [90, 700]); await touch('touchMove', [130, 660]); await touch('touchCancel');
    await wait(m, () => NM.input.touch.x === 0 && !document.getElementById('stick').classList.contains('on'));
    assert.equal(await ev(m, () => visualViewport.scale), 1);
    await near(m); await m.waitForSelector('#prompt:not([hidden])'); await m.tap('#t-act'); await wait(m, () => NM.game.mode !== 'play');

    await goto(m, '1.2'); await seek(m, 'choose'); await m.waitForTimeout(300); await m.tap('#opts-c button'); await wait(m, () => NM.game.flags.has('shrug'));
    await goto(m, '1.6'); await seek(m, 'task'); await touch('touchStart', await mid('#taskb')); await wait(m, () => NM.game.mode !== 'task'); await touch('touchEnd');
    await goto(m, '6.1'); await seek(m, 'task'); await ev(m, () => { NM.game.task.show = 0; });
    const k = await ev(m, () => NM.game.task.pattern[0]); await m.tap(`#seq button:nth-child(${k + 1})`); await wait(m, () => NM.game.task.got === 1);

    await goto(m, '4.6'); await seek(m, 'fight');
    await ev(m, () => { const g = NM.game; g.foes.forEach((f, i) => Object.assign(f, { x: g.p.x, z: g.p.z - 1.5 - i * 3, cool: 99 })); });
    await m.tap('#t-act'); await wait(m, () => NM.game.foes.some(f => f.hp < f.max));
    await m.tap('#t-alt'); await wait(m, () => NM.game.p.shotCool > 0);
    await m.tap('#t-dash'); await wait(m, () => NM.game.p.dashCool > 0);
    await m.setViewportSize({ width: 844, height: 390 }); await wait(m, () => NM.view.R.cw === 844);
    for (const id of ['#t-act', '#t-run', '#t-dash', '#t-alt', '#pause']) {
      const [x, y] = await mid(id);
      assert.ok(await ev(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), `${id} reachable in landscape`);
    }
    await m.tap('#pause svg'); await screen(m, 'paused');
    await m.tap('#settings2'); await m.tap('#o-invert'); assert.equal(await ev(m, () => NM.prefs.invert), true);
    await m.tap('#dlg-settings [data-close]'); await m.tap('#resume'); await screen(m, 'play');
    await finish(m); await m.waitForTimeout(400); assert.ok(await m.isHidden('#touch'));
    await m.tap('#endq'); await screen(m, 'title');

    // offline raid with automatic fire
    await m.tap('#raid'); await wait(m, () => NM.raid?.view && !NM.busy);
    await ev(m, () => { const c = NM.raid.c; setInterval(() => { const f = c.items.find(i => i.type === 'foe' && !i.dead); if (f) { c.x = f.x; c.y = f.y; } }, 30); });
    await wait(m, () => NM.raid.score > 0);
    await m.context().close();
    console.log('touch: scrolling, taps, hold to skip, multi-touch, tasks, fight, landscape, offline raid OK');
  }

  if (want('live')) {
    const small = { viewport: { width: 800, height: 450 } };
    const p1 = await open(small), p2 = await open(small);
    await p1.click('#play'); await wait(p1, () => NM.link.live && !NM.busy);
    await p2.click('#play');
    for (const p of [p1, p2]) { await p.waitForSelector('#net:text("Live · 2 linked")'); await wait(p, () => [...NM.view.peers.values()].some(e => e.f)); }
    await seek(p2, 'play'); await p2.keyboard.down('KeyW');
    await wait(p1, () => [...NM.view.peers.values()][0].z < 8); await p2.keyboard.up('KeyW');
    await wait(p2, () => { const d = document.getElementById('hud').dataset; return d.follow === '1' && d.cues === '1' && d.crowd === '1'; });
    await p2.keyboard.press('KeyG'); await p1.waitForSelector('#feed:has-text("Over here")');
    // the hub credits at most three objectives per update
    for (let i = 1; i <= 4; i++) { await ev(p2, () => NM.link.charge(3)); await wait(p2, i => NM.link.world?.surges > 0 || NM.link.world?.link >= i * 3, i); }
    await wait(p1, () => NM.game.buff > 0); await wait(p2, () => NM.game.buff > 0);

    await p1.click('#pause'); await p1.click('#quit'); await p1.click('#raid');
    await wait(p1, () => NM.raid?.view && !NM.raid.shared);
    await p2.click('#pause'); await p2.click('#quit'); await p2.click('#raid');
    for (const p of [p1, p2]) await wait(p, () => NM.raid?.shared && NM.raid.view && NM.view.cv.peers.size === 1);
    assert.equal(await ev(p1, () => NM.raid.round), await ev(p2, () => NM.raid.round));
    await wait(p1, () => document.querySelectorAll('#crew li').length === 2);
    const [id, hp] = await ev(p1, () => NM.raid.view.foes[0]);
    await ev(p1, id => NM.raid.hit(NM.raid.map.get(id), 40), id);
    await wait(p2, ([id, hp]) => NM.raid.view.foes.find(f => f[0] === id)?.[1] === hp - 40, [id, hp]);
    await ev(p2, id => NM.raid.hit(NM.raid.map.get(id), 40), id);
    await wait(p1, () => NM.raid.view.foes.length === 1);
    await ev(p1, () => NM.raid.hit(NM.raid.map.get(NM.raid.view.foes[0][0]), 80));
    await wait(p2, () => NM.raid.core.hp > 0);
    await p2.keyboard.down('KeyE'); await wait(p1, () => NM.raid.view.hp < NM.raid.view.max); await p2.keyboard.up('KeyE');
    await p2.keyboard.press('Escape'); await screen(p2, 'paused');
    await wait(p1, () => !NM.raid.shared && NM.view.cv.peers.size === 2);
    await p2.click('#resume'); await wait(p1, () => NM.raid.shared && NM.raid.view);
    await p2.context().close(); await wait(p1, () => !NM.raid.shared);
    await p1.context().close();
    console.log('live: echoes, movement, signals, surge, shared raid, handback OK');
  }

  if (want('text')) {
    const t = await open(phone);
    await t.tap('#labs-open'); await t.tap('#labs-progress'); await t.tap('#labs-devices summary');
    await t.tap('#labs-code'); await t.keyboard.type('abc'); assert.equal(await t.inputValue('#labs-code'), 'abc');
    await t.context().close();
    const q = await open({ viewport: { width: 640, height: 360 } }, { query: '?debug', offline: true });
    await q.click('#settings'); await q.selectOption('#o-quality', 'low');
    await wait(q, () => NM.view.R.tier === 'low' && NM.view.K && !NM.view.loading); await q.click('#dlg-settings [data-close]');
    await goto(q, '4.4'); await seek(q, 'run');
    await q.click('#pause'); await q.click('#settings2'); await q.selectOption('#o-quality', 'min');
    await wait(q, () => NM.view.R.tier === 'min' && NM.view.cv && !NM.busy);
    await q.click('#dlg-settings [data-close]'); await q.click('#resume');
    await hold(q, 'KeyD', () => NM.game.course.x > 1);
    await q.context().close();
    console.log('text entry and live quality switching OK');
  }

  if (want('capture')) {
    const f = await open({ viewport: { width: 480, height: 270 } }, { query: '?trailer=1&q=min' });
    const net = []; f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => {
      const A = window.__TRAILER__, out = [];
      await A.scene({ id: '4.6', until: 'fight', hud: true }); A.skip(2); A.step(1 / 60); out.push(A.state(), A.cues().map(c => c.name));
      await A.run({ id: 'mainline', at: 5 }); A.skip(2); A.step(1 / 60, 0.5); out.push(A.state(), A.cues().map(c => c.name));
      await A.scene({ id: '21.2', until: 'say' }); // leaves a stage effect behind
      await A.coop({ hud: true }); A.skip(1); A.step(); out.push(A.state());
      return out;
    });
    const one = await shoot(), two = await shoot();
    assert.equal(one[0].mode, 'fight'); assert.equal(one[2].course, 'mainline'); assert.equal(one[4].mode, 'raid');
    assert.deepEqual(one, two); assert.deepEqual(net, []);
    assert.ok(await f.evaluate(async () => (await window.__TRAILER__.audio({ sec: 1, rate: 22050, moods: [[0, 'matrix']], cues: [{ t: 0.1, name: 'boom' }] })).length > 40000));
    assert.ok(await f.evaluate(async () => {
      const A = window.__TRAILER__; await A.scene({ id: '1.2', until: 'say', hud: true });
      const l = await A.line(1, 'Wage can get in line'); A.step(1 / 60);
      const pcm = atob(await A.audio({ sec: 1, rate: 22050, voices: [{ t: 0, ch: 1, text: 'Wage can get in line' }] }));
      let loud = 0; for (let i = 1; i < pcm.length; i += 2) { const b = pcm.charCodeAt(i); if (b > 8 && b < 248) loud++; }
      return l.sec > 0.5 && l.who === 'case' && loud > 100;
    }), 'trailer mixes voices');
    console.log('capture: deterministic and offline OK');
  }
  if (want('render')) {
    // the fuller renderer: a baked set, a speaking face, the matrix and a drive
    const r = await open({ viewport: { width: 480, height: 270 } }, { query: `?trailer=1&q=${process.env.RENDER_Q || 'medium'}` });
    await wait(r, () => window.__TRAILER__);
    const out = await r.evaluate(async () => {
      const A = window.__TRAILER__, V = A.view, c = document.createElement('canvas'); c.width = 32; c.height = 18;
      const x = c.getContext('2d', { willReadFrequently: true });
      const look = () => {
        A.step(1 / 60); x.drawImage(document.getElementById('scene'), 0, 0, 32, 18);
        const d = x.getImageData(0, 0, 32, 18).data, v = []; for (let i = 0; i < d.length; i += 4) v.push((d[i] + d[i + 1] + d[i + 2]) / 3);
        const mean = v.reduce((a, b) => a + b, 0) / v.length;
        return { ...V.report(), mean, spread: Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / v.length) };
      };
      await A.scene({ id: '1.2', until: (g, k) => k === 'say' && g.line.who === 'ratz', warm: 0.3 });
      const l = await A.line(1, A.game.line.text), face = V.people.get('ratz').f.face; let open = 0;
      for (let i = 0; i < Math.min(90, l.sec * 60); i++) { A.step(1 / 60, 1, false); open = Math.max(open, face.open); }
      const W = V.K.W, set = { ...look(), open, probes: !!W.captured, vol: !!V.R.post.env?.vol, pom: [...W.mats.values()].some(m => m.defines.POM) };
      await A.scene({ id: '7.9', until: (g, k) => k === 'say' && g.line.text.includes('Hello, Case'), warm: 0.6 });
      const cord = V.people.get('me').f.cord, call = { ...look(), held: !!cord?.mesh.visible && !V.K.W.phone.handset.visible };
      await A.run({ id: 'mainline', at: 4, warm: 0.2 }); const matrix = look();
      await A.run({ id: 'cart', at: 2, warm: 0.2 }); const drive = look();
      return { set, call, matrix, drive };
    });
    for (const [k, s] of Object.entries(out)) assert.ok(s.sane && s.mean > 8 && s.mean < 235 && s.spread > 5, `${k} is drawn: ${JSON.stringify(s)}`);
    assert.equal(out.set.world, 'chat'); assert.ok(out.set.probes && out.set.vol && out.set.pom, JSON.stringify(out.set));
    assert.ok(out.set.open > 0.15, 'the speaker\'s mouth moves'); assert.ok(out.call.held, 'the receiver is lifted on its lead');
    assert.equal(out.matrix.world, 'run:mainline'); assert.ok(out.drive.tex > 0); assert.equal(out.drive.track, 1); assert.equal(out.matrix.track, 0);
    await r.context().close();
    console.log('render: set, face, call, matrix and drive OK');
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
